use anchor_lang::prelude::*;

#[event]
pub struct CompanyAttested {
    pub attestation: Pubkey,
    pub authority: Pubkey,
    pub issuer: Pubkey,
    pub root_hash: [u8; 32],
    pub is_local: bool,
    pub expires_at: i64,
    pub timestamp: i64,
}

#[event]
pub struct AttestationRefreshed {
    pub attestation: Pubkey,
    pub authority: Pubkey,
    pub root_hash: [u8; 32],
    pub is_local: bool,
    pub expires_at: i64,
    pub timestamp: i64,
}

#[event]
pub struct AttestationRevoked {
    pub attestation: Pubkey,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ConsortiumCreated {
    pub consortium: Pubkey,
    pub creator: Pubkey,
    pub id: u64,
    pub representative: Pubkey,
    pub contract_hash: [u8; 32],
    pub tender_ref_hash: [u8; 32],
    pub deadline_ts: i64,
    pub fund_total: u64,
    pub local_share_bps: u16,
    pub reserve_bps: u16,
    pub timestamp: i64,
}

#[event]
pub struct MemberFunded {
    pub consortium: Pubkey,
    pub member: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct MemberWithdrew {
    pub consortium: Pubkey,
    pub member: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct ConsortiumSealed {
    pub consortium: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ConsortiumRefunded {
    pub consortium: Pubkey,
    pub total_refunded: u64,
    pub timestamp: i64,
}

#[event]
pub struct OutcomeSet {
    pub consortium: Pubkey,
    pub awarded: bool,
    pub timestamp: i64,
}

#[event]
pub struct FundReleased {
    pub consortium: Pubkey,
    pub total_released: u64,
    pub reserve_released: u64,
    pub timestamp: i64,
}

#[event]
pub struct PaymentDistributed {
    pub consortium: Pubkey,
    pub reference_hash: [u8; 32],
    pub amount: u64,
    pub fee: u64,
    pub reserve: u64,
    pub shares: Vec<u64>,
    pub timestamp: i64,
}

#[event]
pub struct ExpensePaid {
    pub consortium: Pubkey,
    pub payee: Pubkey,
    pub amount: u64,
    pub expense_ref_hash: [u8; 32],
    pub timestamp: i64,
}
