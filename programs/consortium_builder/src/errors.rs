use anchor_lang::prelude::*;

// Lista completa en docs/specs/blockchain/contratos.md §6.
#[error_code]
pub enum ConsortiumError {
    #[msg("No autorizado")]
    Unauthorized,
}
