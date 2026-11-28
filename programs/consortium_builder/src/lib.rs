//! consortium_builder — ver docs/specs/blockchain/contratos.md
//! Esqueleto del scaffold: Mayko completa state, errores e instrucciones (issues #3, #8–#11).
use anchor_lang::prelude::*;

pub mod errors;
pub mod instructions;
pub mod state;

declare_id!("11111111111111111111111111111111");

#[program]
pub mod consortium_builder {
    use super::*;

    /// Placeholder para que el workspace compile. Se reemplaza por `initialize_config`.
    pub fn ping(_ctx: Context<Ping>) -> Result<()> {
        msg!("consortium_builder ok");
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Ping {}
