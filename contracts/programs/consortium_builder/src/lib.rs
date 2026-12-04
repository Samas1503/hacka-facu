//! consortium_builder — ver docs/architecture/blockchain/contratos.md
use anchor_lang::prelude::*;

pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

pub use instructions::*;

declare_id!("4sVjyH5prxD77mueyixQ2kq2puHZ5MW7edBR4n19E4dZ");

#[program]
pub mod consortium_builder {
    use super::*;

    pub fn initialize_config(ctx: Context<InitializeConfig>, attester: Pubkey, usdc_mint: Pubkey, treasury: Pubkey, fee_bps: u16) -> Result<()> {
        instructions::config::initialize_config_handler(ctx, attester, usdc_mint, treasury, fee_bps)
    }

    pub fn update_config(ctx: Context<UpdateConfig>, attester: Pubkey, usdc_mint: Pubkey, treasury: Pubkey, fee_bps: u16) -> Result<()> {
        instructions::config::update_config_handler(ctx, attester, usdc_mint, treasury, fee_bps)
    }

    pub fn attest_company(ctx: Context<AttestCompany>, root_hash: [u8; 32], cuit_commitment: [u8; 32], is_local: bool, expires_at: i64) -> Result<()> {
        instructions::attestations::attest_company_handler(ctx, root_hash, cuit_commitment, is_local, expires_at)
    }

    pub fn refresh_attestation(ctx: Context<RefreshAttestation>, root_hash: [u8; 32], is_local: bool, expires_at: i64) -> Result<()> {
        instructions::attestations::refresh_attestation_handler(ctx, root_hash, is_local, expires_at)
    }

    pub fn revoke_attestation(ctx: Context<RevokeAttestation>) -> Result<()> {
        instructions::attestations::revoke_attestation_handler(ctx)
    }

    pub fn create_consortium(ctx: Context<CreateConsortium>, args: state::CreateConsortiumArgs) -> Result<()> {
        instructions::create_consortium::create_consortium_handler(ctx, args)
    }

    pub fn sign_and_fund<'info>(ctx: Context<'info, SignAndFund<'info>>) -> Result<()> {
        instructions::membership::sign_and_fund_handler(ctx)
    }

    pub fn withdraw_before_seal<'info>(ctx: Context<'info, WithdrawBeforeSeal<'info>>) -> Result<()> {
        instructions::membership::withdraw_before_seal_handler(ctx)
    }

    pub fn refund_if_expired<'info>(ctx: Context<'info, RefundIfExpired<'info>>) -> Result<()> {
        instructions::membership::refund_if_expired_handler(ctx)
    }

    pub fn set_outcome(ctx: Context<SetOutcome>, awarded: bool) -> Result<()> {
        instructions::outcome::set_outcome_handler(ctx, awarded)
    }

    pub fn release_fund<'info>(ctx: Context<'info, ReleaseFund<'info>>) -> Result<()> {
        instructions::outcome::release_fund_handler(ctx)
    }

    pub fn distribute_payment<'info>(ctx: Context<'info, DistributePayment<'info>>, amount: u64, reference_hash: [u8; 32]) -> Result<()> {
        instructions::payments::distribute_payment_handler(ctx, amount, reference_hash)
    }

    pub fn pay_expense<'info>(ctx: Context<'info, PayExpense<'info>>, amount: u64, expense_ref_hash: [u8; 32]) -> Result<()> {
        instructions::payments::pay_expense_handler(ctx, amount, expense_ref_hash)
    }
}
