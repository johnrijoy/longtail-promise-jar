//! Promise Jar: a witnessed promise with a stake, on Solana devnet.
//!
//! Lifecycle (see docs/PLAN.md, "The jar program"):
//!   create  (promiser)  -> Open       stake moves into the jar PDA
//!   accept  (witness)   -> Active
//!   cancel  (promiser)  Open only     refund, close
//!   report_broken (keeper) Active -> Broken   records the receipt (tx signature + trade time)
//!   dispute (promiser)  Broken -> Disputed    only inside the dispute window
//!   resolve_dispute (keeper) Disputed -> paid to witness (uphold) or refunded
//!   settle_broken (anyone) Broken, window over -> stake to witness, close
//!   settle_kept   (anyone) Active, deadline + window over -> refund, close
//!
//! The program cannot see mainnet. The keeper attests a CoinGecko wallet-trades receipt;
//! the receipt's tx signature is stored so anyone can check it on a Solana explorer.

use anchor_lang::prelude::*;
use anchor_lang::system_program;

// Placeholder: replaced by `anchor keys sync` after the first build.
declare_id!("7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1");

/// Shortest dispute window. Short windows are a labelled demo setting only.
pub const MIN_DISPUTE_WINDOW_SECS: i64 = 60;
/// Longest dispute window (7 days). The product default is 48 h.
pub const MAX_DISPUTE_WINDOW_SECS: i64 = 7 * 24 * 60 * 60;

#[program]
pub mod promise_jar {
    use super::*;

    #[allow(clippy::too_many_arguments)]
    pub fn create(
        ctx: Context<Create>,
        jar_id: u64,
        rule_hash: [u8; 32],
        watched: Pubkey,
        deadline: i64,
        dispute_window_secs: i64,
        stake_lamports: u64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(deadline > now, JarError::DeadlineInPast);
        require!(
            (MIN_DISPUTE_WINDOW_SECS..=MAX_DISPUTE_WINDOW_SECS).contains(&dispute_window_secs),
            JarError::BadDisputeWindow
        );
        require!(stake_lamports > 0, JarError::ZeroStake);
        require_keys_neq!(
            ctx.accounts.witness.key(),
            ctx.accounts.promiser.key(),
            JarError::SelfWitness
        );

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.promiser.to_account_info(),
                    to: ctx.accounts.jar.to_account_info(),
                },
            ),
            stake_lamports,
        )?;

        let jar = &mut ctx.accounts.jar;
        jar.promiser = ctx.accounts.promiser.key();
        jar.witness = ctx.accounts.witness.key();
        jar.keeper = ctx.accounts.keeper.key();
        jar.jar_id = jar_id;
        jar.rule_hash = rule_hash;
        jar.watched = watched;
        jar.stake_lamports = stake_lamports;
        jar.created_at = now;
        jar.deadline = deadline;
        jar.dispute_window_secs = dispute_window_secs;
        jar.state = JarState::Open;
        jar.broken_at = 0;
        jar.broken_trade_ts = 0;
        jar.broken_tx = [0u8; 64];
        jar.bump = ctx.bumps.jar;

        emit!(JarCreated { jar: jar.key(), promiser: jar.promiser, witness: jar.witness, deadline });
        Ok(())
    }

    pub fn accept(ctx: Context<Accept>) -> Result<()> {
        let jar = &mut ctx.accounts.jar;
        require!(jar.state == JarState::Open, JarError::WrongState);
        require!(Clock::get()?.unix_timestamp < jar.deadline, JarError::DeadlinePassed);
        jar.state = JarState::Active;
        emit!(JarAccepted { jar: jar.key() });
        Ok(())
    }

    /// The witness never accepted: the promiser takes the stake back. `close` refunds everything.
    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        require!(ctx.accounts.jar.state == JarState::Open, JarError::WrongState);
        Ok(())
    }

    /// Keeper attests that a trade on the watched address broke the rule.
    /// `trade_ts` is the trade's block time from CoinGecko; it must fall inside the promise period.
    pub fn report_broken(ctx: Context<KeeperAction>, tx_sig: [u8; 64], trade_ts: i64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let jar = &mut ctx.accounts.jar;
        require!(jar.state == JarState::Active, JarError::WrongState);
        require!(trade_ts >= jar.created_at && trade_ts <= jar.deadline, JarError::TradeOutsidePeriod);
        require!(trade_ts <= now, JarError::TradeOutsidePeriod); // no trades from the future
        // Late reports are allowed until the deadline plus one window (indexing lag).
        require!(now <= jar.deadline.saturating_add(jar.dispute_window_secs), JarError::ReportTooLate);
        jar.state = JarState::Broken;
        jar.broken_at = now;
        jar.broken_trade_ts = trade_ts;
        jar.broken_tx = tx_sig;
        emit!(JarBroken { jar: jar.key(), trade_ts });
        Ok(())
    }

    pub fn dispute(ctx: Context<Dispute>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let jar = &mut ctx.accounts.jar;
        require!(jar.state == JarState::Broken, JarError::WrongState);
        require!(now < jar.broken_at.saturating_add(jar.dispute_window_secs), JarError::WindowClosed);
        jar.state = JarState::Disputed;
        emit!(JarDisputed { jar: jar.key() });
        Ok(())
    }

    /// MVP: the keeper re-checks the receipt and decides. See docs/DECISIONS.md.
    pub fn resolve_dispute(ctx: Context<Resolve>, uphold: bool) -> Result<()> {
        require!(ctx.accounts.jar.state == JarState::Disputed, JarError::WrongState);
        if uphold {
            let stake = ctx.accounts.jar.stake_lamports;
            move_lamports(
                &ctx.accounts.jar.to_account_info(),
                &ctx.accounts.witness.to_account_info(),
                stake,
            )?;
        }
        emit!(JarResolved { jar: ctx.accounts.jar.key(), upheld: uphold });
        Ok(()) // `close = promiser` returns the rest (rent, and the stake if not upheld)
    }

    pub fn settle_broken(ctx: Context<Settle>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(ctx.accounts.jar.state == JarState::Broken, JarError::WrongState);
        require!(
            now >= ctx.accounts.jar.broken_at.saturating_add(ctx.accounts.jar.dispute_window_secs),
            JarError::WindowOpen
        );
        let stake = ctx.accounts.jar.stake_lamports;
        move_lamports(
            &ctx.accounts.jar.to_account_info(),
            &ctx.accounts.witness.to_account_info(),
            stake,
        )?;
        emit!(JarSettled { jar: ctx.accounts.jar.key(), kept: false });
        Ok(())
    }

    pub fn settle_kept(ctx: Context<Settle>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(ctx.accounts.jar.state == JarState::Active, JarError::WrongState);
        require!(
            now > ctx.accounts.jar.deadline.saturating_add(ctx.accounts.jar.dispute_window_secs),
            JarError::NotYetDue
        );
        emit!(JarSettled { jar: ctx.accounts.jar.key(), kept: true });
        Ok(()) // `close = promiser` refunds stake and rent
    }
}

/// Move lamports out of a program-owned account (the jar) into any account.
/// The jar is owned by this program, so it can debit it directly; no system-program CPI.
fn move_lamports(from: &AccountInfo, to: &AccountInfo, amount: u64) -> Result<()> {
    let new_from = from
        .lamports()
        .checked_sub(amount)
        .ok_or(error!(JarError::Overflow))?;
    let new_to = to
        .lamports()
        .checked_add(amount)
        .ok_or(error!(JarError::Overflow))?;
    **from.try_borrow_mut_lamports()? = new_from;
    **to.try_borrow_mut_lamports()? = new_to;
    Ok(())
}

#[account]
#[derive(InitSpace)]
pub struct Jar {
    pub promiser: Pubkey,
    pub witness: Pubkey,
    pub keeper: Pubkey,
    pub jar_id: u64,
    /// sha256 of the canonical promise JSON (rule, params, watched address, deadline).
    pub rule_hash: [u8; 32],
    /// The mainnet wallet the promise is about (ownership proven off-chain by a signed message).
    pub watched: Pubkey,
    pub stake_lamports: u64,
    pub created_at: i64,
    pub deadline: i64,
    pub dispute_window_secs: i64,
    pub state: JarState,
    pub broken_at: i64,
    pub broken_trade_ts: i64,
    /// Signature of the mainnet trade that broke the promise (the receipt).
    pub broken_tx: [u8; 64],
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum JarState {
    Open,
    Active,
    Broken,
    Disputed,
}

#[derive(Accounts)]
#[instruction(jar_id: u64)]
pub struct Create<'info> {
    #[account(mut)]
    pub promiser: Signer<'info>,
    /// CHECK: any wallet the promiser names; it must sign `accept`.
    pub witness: UncheckedAccount<'info>,
    /// CHECK: the keeper allowed to report a broken promise for this jar.
    pub keeper: UncheckedAccount<'info>,
    #[account(
        init,
        payer = promiser,
        space = 8 + Jar::INIT_SPACE,
        seeds = [b"jar", promiser.key().as_ref(), &jar_id.to_le_bytes()],
        bump
    )]
    pub jar: Account<'info, Jar>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Accept<'info> {
    pub witness: Signer<'info>,
    #[account(mut, has_one = witness)]
    pub jar: Account<'info, Jar>,
}

#[derive(Accounts)]
pub struct Cancel<'info> {
    #[account(mut)]
    pub promiser: Signer<'info>,
    #[account(mut, has_one = promiser, close = promiser)]
    pub jar: Account<'info, Jar>,
}

#[derive(Accounts)]
pub struct KeeperAction<'info> {
    pub keeper: Signer<'info>,
    #[account(mut, has_one = keeper)]
    pub jar: Account<'info, Jar>,
}

#[derive(Accounts)]
pub struct Dispute<'info> {
    pub promiser: Signer<'info>,
    #[account(mut, has_one = promiser)]
    pub jar: Account<'info, Jar>,
}

#[derive(Accounts)]
pub struct Resolve<'info> {
    pub keeper: Signer<'info>,
    #[account(mut, has_one = keeper, has_one = promiser, has_one = witness, close = promiser)]
    pub jar: Account<'info, Jar>,
    /// CHECK: checked by `has_one = promiser`.
    #[account(mut)]
    pub promiser: UncheckedAccount<'info>,
    /// CHECK: checked by `has_one = witness`.
    #[account(mut)]
    pub witness: UncheckedAccount<'info>,
}

/// Anyone may settle (a crank); money only ever goes to the promiser or the witness.
#[derive(Accounts)]
pub struct Settle<'info> {
    #[account(mut, has_one = promiser, has_one = witness, close = promiser)]
    pub jar: Account<'info, Jar>,
    /// CHECK: checked by `has_one = promiser`.
    #[account(mut)]
    pub promiser: UncheckedAccount<'info>,
    /// CHECK: checked by `has_one = witness`.
    #[account(mut)]
    pub witness: UncheckedAccount<'info>,
}

#[event]
pub struct JarCreated {
    pub jar: Pubkey,
    pub promiser: Pubkey,
    pub witness: Pubkey,
    pub deadline: i64,
}
#[event]
pub struct JarAccepted {
    pub jar: Pubkey,
}
#[event]
pub struct JarBroken {
    pub jar: Pubkey,
    pub trade_ts: i64,
}
#[event]
pub struct JarDisputed {
    pub jar: Pubkey,
}
#[event]
pub struct JarResolved {
    pub jar: Pubkey,
    pub upheld: bool,
}
#[event]
pub struct JarSettled {
    pub jar: Pubkey,
    pub kept: bool,
}

#[error_code]
pub enum JarError {
    #[msg("The deadline must be in the future")]
    DeadlineInPast,
    #[msg("The deadline has passed")]
    DeadlinePassed,
    #[msg("Dispute window must be between 60 seconds and 7 days")]
    BadDisputeWindow,
    #[msg("The stake must be more than zero")]
    ZeroStake,
    #[msg("You can't be your own witness")]
    SelfWitness,
    #[msg("The jar is not in the right state for this action")]
    WrongState,
    #[msg("The reported trade is outside the promise period")]
    TradeOutsidePeriod,
    #[msg("Too late to report: the deadline plus the dispute window has passed")]
    ReportTooLate,
    #[msg("The dispute window has closed")]
    WindowClosed,
    #[msg("The dispute window is still open")]
    WindowOpen,
    #[msg("The promise period and dispute window are not over yet")]
    NotYetDue,
    #[msg("Arithmetic overflow")]
    Overflow,
}
