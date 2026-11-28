mod common;

use anchor_lang::solana_program::clock::Clock;
use anchor_litesvm::{AssertionHelpers, Signer};
use common::*;
use consortium_builder::state::{Consortium, ConsortiumStatus};

#[test]
fn refund_if_expired_time_travel_returns_partial_deposits_to_each_funder() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);

    let member_specs = max_member_specs();
    assert_eq!(member_specs.len(), 8);
    let fixture = create_deterministic_consortium_with_config(&mut ctx, &env, 9_002, 0, vec![], &member_specs);

    let funded_indices = [0usize, 1, 4, 6];
    for index in funded_indices {
        sign_and_fund(&mut ctx, &env, &fixture, index).assert_success();
    }

    let expected_vault: u64 = funded_indices.iter().map(|index| member_specs[*index].fund_amount).sum();
    ctx.svm.assert_token_balance(&fixture.fund_vault, expected_vault);
    let consortium_before: Consortium = ctx.get_account(&fixture.consortium).unwrap();
    for (index, member) in consortium_before.members.iter().enumerate() {
        assert_eq!(member.signed, funded_indices.contains(&index));
        assert_eq!(member.deposited, if funded_indices.contains(&index) { member_specs[index].fund_amount } else { 0 });
    }

    let mut clock = ctx.svm.get_sysvar::<Clock>();
    clock.unix_timestamp = fixture.deadline_ts + 1;
    ctx.svm.set_sysvar(&clock);
    ctx.svm.expire_blockhash();

    let ix = refund_ix(&ctx, &env, &fixture, env.admin.pubkey(), &fixture.member_atas);
    let refund_result = ctx.execute_instruction(ix, &[&env.admin]).unwrap();
    refund_result.assert_success();
    println!("CU_MEASURE refund_if_expired/8_members_partially_funded: {} CU", refund_result.compute_units());

    assert_eq!(consortium_status(&ctx, fixture.consortium), ConsortiumStatus::Refunded);
    ctx.svm.assert_token_balance(&fixture.fund_vault, 0);

    // Cada ATA empezó con fund_amount * 2. Tras fondear y ser reembolsado,
    // todos vuelven exactamente a ese balance; los no fondeados nunca cambiaron.
    for (index, ata) in fixture.member_atas.iter().enumerate() {
        ctx.svm.assert_token_balance(ata, member_specs[index].fund_amount * 2);
    }

    let consortium_after: Consortium = ctx.get_account(&fixture.consortium).unwrap();
    for member in &consortium_after.members {
        assert!(!member.signed);
        assert_eq!(member.deposited, 0);
    }
}
