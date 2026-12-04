use anchor_lang::prelude::*;

pub const MAX_MEMBERS: usize = 8;
pub const MAX_EXPENSE_PAYEES: usize = 4;
pub const MAX_FEE_BPS: u16 = 100;
pub const MAX_RESERVE_BPS: u16 = 3_000;
pub const BPS_DENOMINATOR: u128 = 10_000;
pub const MIN_LOCAL_SHARE_BPS: u16 = 3_000;
pub const MAX_DEADLINE_SECONDS: i64 = 30 * 24 * 60 * 60;

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub attester: Pubkey,
    pub usdc_mint: Pubkey,
    pub treasury: Pubkey,
    pub fee_bps: u16,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CompanyAttestation {
    pub authority: Pubkey,
    pub issuer: Pubkey,
    pub root_hash: [u8; 32],
    pub cuit_commitment: [u8; 32],
    pub is_local: bool,
    pub issued_at: i64,
    pub expires_at: i64,
    pub revoked: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum ConsortiumStatus {
    Open,
    Sealed,
    Awarded,
    Lost,
    Refunded,
    Closed,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace)]
pub struct Member {
    pub authority: Pubkey,
    pub share_bps: u16,
    pub fund_amount: u64,
    pub deposited: u64,
    pub signed: bool,
}

#[account]
#[derive(InitSpace)]
pub struct Consortium {
    pub creator: Pubkey,
    pub id: u64,
    pub representative: Pubkey,
    pub status: ConsortiumStatus,
    pub mint: Pubkey,
    pub contract_hash: [u8; 32],
    pub tender_ref_hash: [u8; 32],
    pub deadline_ts: i64,
    pub fund_total: u64,
    pub local_share_bps: u16,
    pub total_distributed: u64,
    pub payments_count: u32,
    pub created_at: i64,
    pub reserve_bps: u16,
    #[max_len(MAX_EXPENSE_PAYEES)]
    pub expense_payees: Vec<Pubkey>,
    #[max_len(MAX_MEMBERS)]
    pub members: Vec<Member>,
    pub bump: u8,
    pub vault_bump: u8,
    pub reserve_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy)]
pub struct MemberInput {
    pub authority: Pubkey,
    pub share_bps: u16,
    pub fund_amount: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CreateConsortiumArgs {
    pub id: u64,
    pub members: Vec<MemberInput>,
    pub representative_index: u8,
    pub contract_hash: [u8; 32],
    pub tender_ref_hash: [u8; 32],
    pub deadline_ts: i64,
    pub reserve_bps: u16,
    pub expense_payees: Vec<Pubkey>,
}

#[account]
#[derive(InitSpace)]
pub struct PaymentReceipt {
    pub consortium: Pubkey,
    pub reference_hash: [u8; 32],
    pub payer: Pubkey,
    pub amount: u64,
    pub fee: u64,
    pub reserve: u64,
    pub paid_at: i64,
    pub bump: u8,
}
