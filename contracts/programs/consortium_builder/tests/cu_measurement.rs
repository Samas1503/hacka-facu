mod common;

use anchor_litesvm::{Signer, TestHelpers};
use common::*;

const DEFAULT_INSTRUCTION_CU_LIMIT: u64 = 200_000;
const MAX_TRANSACTION_CU_LIMIT: u64 = 1_400_000;
const RISK_THRESHOLD_CU: u64 = DEFAULT_INSTRUCTION_CU_LIMIT * 70 / 100;

fn report_cu(label: &str, cu: u64) {
    let default_pct = cu as f64 * 100.0 / DEFAULT_INSTRUCTION_CU_LIMIT as f64;
    let max_pct = cu as f64 * 100.0 / MAX_TRANSACTION_CU_LIMIT as f64;
    println!(
        "CU_MEASURE {label}: {cu} CU ({default_pct:.2}% del default 200k, {max_pct:.2}% del máximo 1.4M)"
    );
}

fn assert_no_compute_budget_risk(label: &str, cu: u64) {
    assert!(
        cu <= MAX_TRANSACTION_CU_LIMIT,
        "{label} consumió {cu} CU, por encima del máximo de transacción ({MAX_TRANSACTION_CU_LIMIT})"
    );
    assert!(
        cu <= RISK_THRESHOLD_CU,
        "{label} consumió {cu} CU, por encima del umbral de riesgo de 70% del default ({RISK_THRESHOLD_CU})"
    );
}

#[test]
fn measure_critical_instruction_compute_units_with_eight_members() {
    let mut ctx = test_ctx();
    let env = setup_env(&mut ctx);
    initialize_config(&mut ctx, &env);

    let payee = ctx.svm.create_funded_account(1_000_000_000).unwrap();
    let member_specs = max_member_specs();
    assert_eq!(member_specs.len(), 8);
    assert_eq!(member_specs.iter().map(|m| m.share_bps as u32).sum::<u32>(), 10_000);

    let fixture = prepare_deterministic_consortium_accounts(&mut ctx, &env, 9_001, &member_specs);
    let create_ix = build_create_consortium_ix(
        &ctx,
        &env,
        &fixture,
        9_001,
        1_000,
        vec![payee.pubkey()],
        &member_specs,
    );
    let create_result = ctx.execute_instruction(create_ix, &[&fixture.members[0]]).unwrap();
    create_result.assert_success();
    let create_cu = create_result.compute_units();
    report_cu("create_consortium/8_members", create_cu);

    let mut sign_cus = Vec::new();
    for index in 0..fixture.members.len() {
        let sign_result = sign_and_fund(&mut ctx, &env, &fixture, index);
        sign_result.assert_success();
        let cu = sign_result.compute_units();
        report_cu(&format!("sign_and_fund/8_members/index_{index}"), cu);
        sign_cus.push(cu);
    }
    let sign_max_cu = *sign_cus.iter().max().unwrap();
    let sign_last_cu = *sign_cus.last().unwrap();
    report_cu("sign_and_fund/8_members/max", sign_max_cu);
    report_cu("sign_and_fund/8_members/final_seal", sign_last_cu);

    set_outcome(&mut ctx, &fixture, true).assert_success();

    let payment_amount = 500_000;
    let (payer, payer_ata) = funded_token_account(&mut ctx, &env, payment_amount);
    let distribute_result = execute_distribute_payment(
        &mut ctx,
        &env,
        &fixture,
        &payer,
        payer_ata,
        payment_amount,
        [42; 32],
    );
    distribute_result.assert_success();
    let distribute_cu = distribute_result.compute_units();
    report_cu("distribute_payment/8_members", distribute_cu);

    println!(
        "CU_SUMMARY create_consortium={create_cu} sign_and_fund_max={sign_max_cu} sign_and_fund_final_seal={sign_last_cu} distribute_payment={distribute_cu}"
    );

    assert_no_compute_budget_risk("create_consortium con 8 miembros", create_cu);
    assert_no_compute_budget_risk("sign_and_fund con 8 miembros", sign_max_cu);
    assert_no_compute_budget_risk("distribute_payment con 8 miembros", distribute_cu);
}
