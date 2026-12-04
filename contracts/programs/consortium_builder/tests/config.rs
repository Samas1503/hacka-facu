use anchor_lang::prelude::Pubkey;
use anchor_lang::solana_program::system_program;
use anchor_litesvm::{AnchorLiteSVM, AssertionHelpers, TestHelpers};
use anchor_spl::token;
use anchor_litesvm::Signer;

fn test_ctx() -> anchor_litesvm::AnchorContext {
    AnchorLiteSVM::build_with_program(
        consortium_builder::ID,
        include_bytes!("../../../target/deploy/consortium_builder.so"),
    )
}

#[test]
fn initialize_config_stores_admin_attester_mint_treasury_and_fee() {
    let mut ctx = test_ctx();
    let admin = ctx.svm.create_funded_account(10_000_000_000).unwrap();
    let attester = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let treasury_owner = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let usdc_mint = ctx.svm.create_token_mint(&admin, 6).unwrap();
    let treasury = ctx
        .svm
        .create_associated_token_account(&usdc_mint.pubkey(), &treasury_owner)
        .unwrap();
    let (config_pda, _) = Pubkey::find_program_address(&[b"config"], &consortium_builder::ID);

    let ix = ctx
        .program()
        .accounts(consortium_builder::accounts::InitializeConfig {
            admin: admin.pubkey(),
            config: config_pda,
            usdc_mint: usdc_mint.pubkey(),
            treasury,
            token_program: token::ID,
            system_program: system_program::id(),
        })
        .args(consortium_builder::instruction::InitializeConfig {
            attester: attester.pubkey(),
            usdc_mint: usdc_mint.pubkey(),
            treasury,
            fee_bps: 50,
        })
        .instruction()
        .unwrap();

    ctx.execute_instruction(ix, &[&admin])
        .unwrap()
        .assert_success();

    ctx.svm.assert_account_exists(&config_pda);
    let config: consortium_builder::state::Config = ctx.get_account(&config_pda).unwrap();
    assert_eq!(config.admin, admin.pubkey());
    assert_eq!(config.attester, attester.pubkey());
    assert_eq!(config.usdc_mint, usdc_mint.pubkey());
    assert_eq!(config.treasury, treasury);
    assert_eq!(config.fee_bps, 50);
}

#[test]
fn initialize_config_rejects_fee_above_one_percent() {
    let mut ctx = test_ctx();
    let admin = ctx.svm.create_funded_account(10_000_000_000).unwrap();
    let attester = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let treasury_owner = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let usdc_mint = ctx.svm.create_token_mint(&admin, 6).unwrap();
    let treasury = ctx.svm.create_associated_token_account(&usdc_mint.pubkey(), &treasury_owner).unwrap();
    let (config_pda, _) = Pubkey::find_program_address(&[b"config"], &consortium_builder::ID);
    let ix = ctx.program()
        .accounts(consortium_builder::accounts::InitializeConfig {
            admin: admin.pubkey(), config: config_pda, usdc_mint: usdc_mint.pubkey(), treasury,
            token_program: token::ID, system_program: system_program::id(),
        })
        .args(consortium_builder::instruction::InitializeConfig {
            attester: attester.pubkey(), usdc_mint: usdc_mint.pubkey(), treasury, fee_bps: 101,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&admin]).unwrap().assert_anchor_error("FeeTooHigh");
}

#[test]
fn update_config_rejects_non_admin() {
    let mut ctx = test_ctx();
    let admin = ctx.svm.create_funded_account(10_000_000_000).unwrap();
    let attester = ctx.svm.create_funded_account(2_000_000_000).unwrap();
    let treasury_owner = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let usdc_mint = ctx.svm.create_token_mint(&admin, 6).unwrap();
    let treasury = ctx.svm.create_associated_token_account(&usdc_mint.pubkey(), &treasury_owner).unwrap();
    let (config_pda, _) = Pubkey::find_program_address(&[b"config"], &consortium_builder::ID);
    let init_ix = ctx.program()
        .accounts(consortium_builder::accounts::InitializeConfig {
            admin: admin.pubkey(), config: config_pda, usdc_mint: usdc_mint.pubkey(), treasury,
            token_program: token::ID, system_program: system_program::id(),
        })
        .args(consortium_builder::instruction::InitializeConfig {
            attester: attester.pubkey(), usdc_mint: usdc_mint.pubkey(), treasury, fee_bps: 50,
        })
        .instruction().unwrap();
    ctx.execute_instruction(init_ix, &[&admin]).unwrap().assert_success();
    ctx.svm.expire_blockhash();

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::UpdateConfig {
            admin: attester.pubkey(), config: config_pda, usdc_mint: usdc_mint.pubkey(), treasury,
            token_program: token::ID,
        })
        .args(consortium_builder::instruction::UpdateConfig {
            attester: attester.pubkey(), usdc_mint: usdc_mint.pubkey(), treasury, fee_bps: 25,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&attester]).unwrap().assert_anchor_error("Unauthorized");
}


#[test]
fn update_config_updates_values_and_rejects_fee_above_cap() {
    let mut ctx = test_ctx();
    let admin = ctx.svm.create_funded_account(10_000_000_000).unwrap();
    let attester = ctx.svm.create_funded_account(2_000_000_000).unwrap();
    let replacement_attester = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let treasury_owner = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let usdc_mint = ctx.svm.create_token_mint(&admin, 6).unwrap();
    let treasury = ctx.svm.create_associated_token_account(&usdc_mint.pubkey(), &treasury_owner).unwrap();
    let (config_pda, _) = Pubkey::find_program_address(&[b"config"], &consortium_builder::ID);
    let init_ix = ctx.program()
        .accounts(consortium_builder::accounts::InitializeConfig {
            admin: admin.pubkey(), config: config_pda, usdc_mint: usdc_mint.pubkey(), treasury,
            token_program: token::ID, system_program: system_program::id(),
        })
        .args(consortium_builder::instruction::InitializeConfig {
            attester: attester.pubkey(), usdc_mint: usdc_mint.pubkey(), treasury, fee_bps: 50,
        })
        .instruction().unwrap();
    ctx.execute_instruction(init_ix, &[&admin]).unwrap().assert_success();
    ctx.svm.expire_blockhash();

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::UpdateConfig {
            admin: admin.pubkey(), config: config_pda, usdc_mint: usdc_mint.pubkey(), treasury,
            token_program: token::ID,
        })
        .args(consortium_builder::instruction::UpdateConfig {
            attester: replacement_attester.pubkey(), usdc_mint: usdc_mint.pubkey(), treasury, fee_bps: 25,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&admin]).unwrap().assert_success();
    let config: consortium_builder::state::Config = ctx.get_account(&config_pda).unwrap();
    assert_eq!(config.attester, replacement_attester.pubkey());
    assert_eq!(config.fee_bps, 25);
    ctx.svm.expire_blockhash();

    let ix = ctx.program()
        .accounts(consortium_builder::accounts::UpdateConfig {
            admin: admin.pubkey(), config: config_pda, usdc_mint: usdc_mint.pubkey(), treasury,
            token_program: token::ID,
        })
        .args(consortium_builder::instruction::UpdateConfig {
            attester: replacement_attester.pubkey(), usdc_mint: usdc_mint.pubkey(), treasury, fee_bps: 101,
        })
        .instruction().unwrap();
    ctx.execute_instruction(ix, &[&admin]).unwrap().assert_anchor_error("FeeTooHigh");
}
