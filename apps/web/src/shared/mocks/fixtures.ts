import type {
  ApproveCompanyResponse,
  ApproveContractResponse,
  AttesterQueueResponse,
  AuthNonceResponse,
  AuthVerifyResponse,
  CompatibilityResponse,
  ConfirmTxResponse,
  CreateCompanyResponse,
  CreateConsortiumResponse,
  CreateTenderResponse,
  FaucetResponse,
  GenerateContractResponse,
  GetCompanyResponse,
  GetConsortiumResponse,
  GetTenderResponse,
  ListCompaniesResponse,
  ListConsortiaResponse,
  ListDocumentsResponse,
  ListPaymentsResponse,
  ListTendersResponse,
  MeResponse,
  PreparePaymentResponse,
  PrepareTxResponse,
  RevokeCompanyResponse,
  VerifyResponse,
} from "@/shared/api";

/** Wallets demo (base58 válidos, solo forma — no keypairs reales). */
export const WALLETS = {
  user: "HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH",
  attester: "Attestro1111111111111111111111111111111111",
  minera: "MineraDemo1111111111111111111111111111111",
  andinos: "AndinosJuj11111111111111111111111111111111",
  puna: "MetaPunaJy11111111111111111111111111111111",
  servicios: "ServMinJuj1111111111111111111111111111111",
  cordoba: "LogiCbaSur11111111111111111111111111111111",
  consortium: "ConsorcioPda111111111111111111111111111111",
} as const;

const HASH_A =
  "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0";
const HASH_B =
  "b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01a";
const HASH_CONTRACT =
  "c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01ab2";
const HASH_TENDER =
  "d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01ab2c3";
const HASH_REF =
  "e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01ab2c3d4";

export const IDS = {
  user: "11111111-1111-4111-a111-111111111111",
  attester: "22222222-2222-4222-a222-222222222222",
  minera: "33333333-3333-4333-a333-333333333333",
  companyAndinos: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  companyPuna: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  companyServicios: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  companyCordoba: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  tender: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  consortium: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  draft: "abcdef01-2345-4678-9abc-def012345678",
  payment: "fedcba09-8765-4321-8fed-cba987654321",
  docAfip: "10101010-1010-4010-a010-101010101010",
  docArt: "20202020-2020-4020-a020-202020202020",
  docReg: "30303030-3030-4030-a030-303030303030",
} as const;

/** 50.000 USDC en unidades mínimas (6 decimales). */
export const PAYMENT_AMOUNT = "50000000000";

export const fixtureAuthNonce: AuthNonceResponse = {
  nonce: "n0nc3d3m0abcdef0123456789abcdef01",
  message: `hacka-facu quiere que inicies sesión con tu cuenta de Solana:
${WALLETS.user}

URI: http://localhost:3000
Chain: solana:devnet
Nonce: n0nc3d3m0abcdef0123456789abcdef01
Issued At: 2026-03-15T10:00:00.000Z`,
  expiresAt: "2026-03-15T10:05:00.000Z",
};

export const fixtureAuthVerify: AuthVerifyResponse = {
  userId: IDS.user,
  wallet: WALLETS.user,
  role: "user",
};

export const fixtureMe: MeResponse = {
  userId: IDS.user,
  wallet: WALLETS.user,
  role: "user",
  displayName: "Operador Andinos",
  isDemoMinera: false,
  companies: [
    {
      id: IDS.companyAndinos,
      legalName: "Transportes Andinos del Norte SRL",
      role: "owner",
      status: "VERIFIED",
    },
  ],
};

const companyAndinos: CreateCompanyResponse = {
  id: IDS.companyAndinos,
  legalName: "Transportes Andinos del Norte SRL",
  cuitMasked: "30-XXXXXXXX-9",
  rubro: "logística",
  isLocalJujuy: true,
  status: "VERIFIED",
  authorityWallet: WALLETS.andinos,
  capabilities: {
    fleet: { trucks: 12, machines: 2 },
    certifications: ["ISO_9001"],
    experienceYears: 8,
    services: ["transporte_mineral", "logistica_mina"],
  },
  attestation: {
    status: "ACTIVE",
    expiresAt: "2027-01-15T00:00:00.000Z",
    isLocal: true,
    attestationPda: "AttestAndinos111111111111111111111111111",
  },
};

const companyPuna: CreateCompanyResponse = {
  id: IDS.companyPuna,
  legalName: "Metalúrgica Puna SA",
  cuitMasked: "30-XXXXXXXX-7",
  rubro: "metalúrgica",
  isLocalJujuy: true,
  status: "VERIFIED",
  authorityWallet: WALLETS.puna,
  capabilities: {
    fleet: { trucks: 2, machines: 6 },
    certifications: ["ISO_14001", "IRAM"],
    experienceYears: 15,
    services: ["fabricacion_estructuras", "soldadura"],
  },
  attestation: {
    status: "ACTIVE",
    expiresAt: "2026-12-01T00:00:00.000Z",
    isLocal: true,
    attestationPda: "AttestPuna111111111111111111111111111111",
  },
};

const companyServicios: CreateCompanyResponse = {
  id: IDS.companyServicios,
  legalName: "Servicios Mineros Jujeños SA",
  cuitMasked: "33-XXXXXXXX-1",
  rubro: "servicios mineros",
  isLocalJujuy: true,
  status: "VERIFIED",
  authorityWallet: WALLETS.servicios,
  capabilities: {
    fleet: { trucks: 4, machines: 3 },
    certifications: ["ART_CERT"],
    experienceYears: 10,
    services: ["perforacion", "mantenimiento"],
  },
  attestation: {
    status: "ACTIVE",
    expiresAt: "2027-03-01T00:00:00.000Z",
    isLocal: true,
    attestationPda: "AttestServicios1111111111111111111111111",
  },
};

const companyCordoba: CreateCompanyResponse = {
  id: IDS.companyCordoba,
  legalName: "Logística Córdoba Sur SA",
  cuitMasked: "30-XXXXXXXX-4",
  rubro: "logística",
  isLocalJujuy: false,
  status: "VERIFIED",
  authorityWallet: WALLETS.cordoba,
  capabilities: {
    fleet: { trucks: 30, machines: 0 },
    certifications: ["ISO_9001"],
    experienceYears: 20,
    services: ["transporte_larga_distancia"],
  },
  attestation: {
    status: "ACTIVE",
    expiresAt: "2026-11-01T00:00:00.000Z",
    isLocal: false,
    attestationPda: "AttestCordoba11111111111111111111111111",
  },
};

export const fixtureCompanies: ListCompaniesResponse = {
  items: [companyAndinos, companyPuna, companyServicios, companyCordoba],
  nextCursor: null,
};

export const fixtureCompany: GetCompanyResponse = {
  ...companyAndinos,
  rootHash: HASH_A,
};

export const fixtureCreateCompany: CreateCompanyResponse = {
  ...companyAndinos,
  status: "PENDING_VERIFICATION",
  attestation: null,
};

export const fixtureDocuments: ListDocumentsResponse = {
  items: [
    {
      id: IDS.docAfip,
      companyId: IDS.companyAndinos,
      docType: "AFIP_LIBRE_DEUDA",
      sizeBytes: 245_760,
      fileSha256: HASH_A,
      issuedAt: "2025-11-01",
      expiresAt: "2026-11-01",
      review: "APPROVED",
      createdAt: "2025-11-02T14:00:00.000Z",
    },
    {
      id: IDS.docArt,
      companyId: IDS.companyAndinos,
      docType: "ART",
      sizeBytes: 180_224,
      fileSha256: HASH_B,
      issuedAt: "2025-10-15",
      expiresAt: "2026-10-15",
      review: "APPROVED",
      createdAt: "2025-10-16T09:30:00.000Z",
    },
    {
      id: IDS.docReg,
      companyId: IDS.companyAndinos,
      docType: "REG_290",
      sizeBytes: 98_304,
      fileSha256:
        "f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01ab2c3d4e5",
      issuedAt: "2025-09-01",
      expiresAt: "2027-01-15",
      review: "APPROVED",
      createdAt: "2025-09-02T11:00:00.000Z",
    },
  ],
};

export const fixtureAttesterQueue: AttesterQueueResponse = {
  items: [
    {
      companyId: IDS.companyAndinos,
      legalName: "Transportes Andinos del Norte SRL",
      cuitMasked: "30-XXXXXXXX-9",
      rubro: "logística",
      isLocalJujuy: true,
      status: "PENDING_VERIFICATION",
      documentsPending: 0,
      missingRequired: [],
      documents: fixtureDocuments.items,
      submittedAt: "2026-03-10T12:00:00.000Z",
    },
  ],
};

export const fixtureApprove: ApproveCompanyResponse = {
  companyId: IDS.companyAndinos,
  status: "VERIFIED",
  attestationPda: "AttestAndinos111111111111111111111111111",
  rootHash: HASH_A,
  expiresAt: "2027-01-15T00:00:00.000Z",
  txSignature: "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBipZvGW9sV9DiZfVHhN8eYV8Kp",
};

export const fixtureRevoke: RevokeCompanyResponse = {
  companyId: IDS.companyAndinos,
  status: "REVOKED",
  txSignature: "4uQeVjHKdqJ8cYaQjWJmZ8zqKzqKzqKzqKzqKzqKzqKzqKzqKzqKzqKzqKzqKzq",
};

export const fixtureTender: CreateTenderResponse = {
  id: IDS.tender,
  title: "Servicio de transporte y estructuras — Mina Aguilar ampliación 2026",
  miningCompany: "Minera Aguilar SA",
  deadline: "2026-08-31T23:59:59.000Z",
  requiredLocalBps: 3000,
  estimatedAmountUsd: 2_500_000,
  aiModel: "anthropic/claude-sonnet-4.5",
  aiFallback: false,
  createdAt: "2026-03-01T10:00:00.000Z",
  updatedAt: "2026-03-01T10:00:00.000Z",
  sourceUrl: "https://example.com/pliegos/aguilar-2026",
  hasPdf: false,
  requirements: {
    title: "Servicio de transporte y estructuras — Mina Aguilar ampliación 2026",
    miningCompany: "Minera Aguilar SA",
    deadline: "2026-08-31T23:59:59.000Z",
    requiredLocalBps: 3000,
    minFleet: { trucks: 8, machines: 4 },
    requiredCertifications: ["ISO_9001", "ART_CERT"],
    requiredExperienceYears: 5,
    requiredServices: [
      "transporte_mineral",
      "fabricacion_estructuras",
      "mantenimiento",
    ],
    bidGuaranteePct: 5,
    estimatedAmountUsd: 2_500_000,
  },
};

export const fixtureTenders: ListTendersResponse = {
  items: [
    {
      id: fixtureTender.id,
      title: fixtureTender.title,
      miningCompany: fixtureTender.miningCompany,
      deadline: fixtureTender.deadline,
      requiredLocalBps: fixtureTender.requiredLocalBps,
      estimatedAmountUsd: fixtureTender.estimatedAmountUsd,
      aiModel: fixtureTender.aiModel,
      aiFallback: fixtureTender.aiFallback,
      createdAt: fixtureTender.createdAt,
      updatedAt: fixtureTender.updatedAt,
    },
  ],
  nextCursor: null,
};

export const fixtureGetTender: GetTenderResponse = fixtureTender;

/** Consorcio Sealed 45/35/20 (Andinos / Puna / Servicios). */
export const fixtureConsortium: CreateConsortiumResponse = {
  id: IDS.consortium,
  name: "UTE Aguilar Transporte y Estructuras",
  tenderId: IDS.tender,
  status: "SEALED",
  representativeCompanyId: IDS.companyAndinos,
  deadlineAt: "2026-07-15T23:59:59.000Z",
  fundTotal: "150000000000", // 150.000 USDC
  localShareBps: 10000,
  consortiumPda: WALLETS.consortium,
  createdAt: "2026-03-05T16:00:00.000Z",
  contractHash: HASH_CONTRACT,
  tenderRefHash: HASH_TENDER,
  bidGuaranteePolicy: "POL-AGU-2026-0042",
  lastReconciledAt: "2026-03-20T08:00:00.000Z",
  fundVault: "FvndVaut9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsG",
  reserveVault: "RserveVaut5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTV",
  reserveBps: 1000,
  expensePayees: [
    { wallet: WALLETS.cordoba, label: "Subcontratista · Logística Córdoba Sur" },
  ],
  createTx: "CreateTxSig1111111111111111111111111111111111111111111111111111",
  outcomeTx: null,
  txs: [
    {
      signature: "CreateTxSig1111111111111111111111111111111111111111111111111111",
      kind: "CREATE_CONSORTIUM",
      status: "CONFIRMED",
      verifiedAt: "2026-03-05T16:00:10.000Z",
    },
    {
      signature: "SignTxAndinos1111111111111111111111111111111111111111111111111",
      kind: "SIGN_AND_FUND",
      status: "CONFIRMED",
      verifiedAt: "2026-03-12T11:00:05.000Z",
    },
  ],
  members: [
    {
      companyId: IDS.companyAndinos,
      legalName: "Transportes Andinos del Norte SRL",
      memberWallet: WALLETS.andinos,
      shareBps: 4500,
      fundAmount: "67500000000",
      position: 0,
      isLocalJujuy: true,
      deposited: "67500000000",
      signedAt: "2026-03-12T11:00:00.000Z",
      signTx: "SignTxAndinos1111111111111111111111111111111111111111111111111",
      refundTx: null,
    },
    {
      companyId: IDS.companyPuna,
      legalName: "Metalúrgica Puna SA",
      memberWallet: WALLETS.puna,
      shareBps: 3500,
      fundAmount: "52500000000",
      position: 1,
      isLocalJujuy: true,
      deposited: "52500000000",
      signedAt: "2026-03-12T14:30:00.000Z",
      signTx: "SignTxPuna111111111111111111111111111111111111111111111111111",
      refundTx: null,
    },
    {
      companyId: IDS.companyServicios,
      legalName: "Servicios Mineros Jujeños SA",
      memberWallet: WALLETS.servicios,
      shareBps: 2000,
      fundAmount: "30000000000",
      position: 2,
      isLocalJujuy: true,
      deposited: "30000000000",
      signedAt: "2026-03-13T09:15:00.000Z",
      signTx: "SignTxServicios1111111111111111111111111111111111111111111111",
      refundTx: null,
    },
  ],
};

export const fixtureConsortia: ListConsortiaResponse = {
  items: [
    {
      id: fixtureConsortium.id,
      name: fixtureConsortium.name,
      tenderId: fixtureConsortium.tenderId,
      status: fixtureConsortium.status,
      representativeCompanyId: fixtureConsortium.representativeCompanyId,
      deadlineAt: fixtureConsortium.deadlineAt,
      fundTotal: fixtureConsortium.fundTotal,
      localShareBps: fixtureConsortium.localShareBps,
      consortiumPda: fixtureConsortium.consortiumPda,
      createdAt: fixtureConsortium.createdAt,
    },
  ],
  nextCursor: null,
};

export const fixtureGetConsortium: GetConsortiumResponse = fixtureConsortium;

export const fixtureCompatibility: CompatibilityResponse = {
  consortiumId: IDS.consortium,
  localShareBps: 10000,
  requiredLocalBps: 3000,
  localOk: true,
  coveredRequirements: [
    "transporte_mineral",
    "fabricacion_estructuras",
    "mantenimiento",
    "fleet.trucks",
    "fleet.machines",
  ],
  missingRequirements: [],
  attestationsOk: true,
  members: [
    {
      companyId: IDS.companyAndinos,
      legalName: "Transportes Andinos del Norte SRL",
      isLocalJujuy: true,
      attestationActive: true,
      attestationExpiresAt: "2027-01-15T00:00:00.000Z",
    },
    {
      companyId: IDS.companyPuna,
      legalName: "Metalúrgica Puna SA",
      isLocalJujuy: true,
      attestationActive: true,
      attestationExpiresAt: "2026-12-01T00:00:00.000Z",
    },
    {
      companyId: IDS.companyServicios,
      legalName: "Servicios Mineros Jujeños SA",
      isLocalJujuy: true,
      attestationActive: true,
      attestationExpiresAt: "2027-03-01T00:00:00.000Z",
    },
  ],
};

export const fixtureGenerateContract: GenerateContractResponse = {
  id: IDS.draft,
  version: 1,
  sha256: HASH_CONTRACT,
  frozen: false,
  aiModel: "fallback",
  promptVersion: "2026-11-28.v1",
  createdAt: "2026-03-01T12:00:00.000Z",
  approvals: [],
  pendingCompanyIds: [
    IDS.companyAndinos,
    IDS.companyPuna,
    IDS.companyServicios,
  ],
};

export const fixtureApproveContract: ApproveContractResponse = {
  version: 1,
  frozen: true,
  contractHash: HASH_CONTRACT,
  approvals: [
    {
      companyId: IDS.companyAndinos,
      userId: IDS.user,
      approvedAt: "2026-03-01T12:05:00.000Z",
    },
    {
      companyId: IDS.companyPuna,
      userId: IDS.user,
      approvedAt: "2026-03-01T12:06:00.000Z",
    },
    {
      companyId: IDS.companyServicios,
      userId: IDS.user,
      approvedAt: "2026-03-01T12:07:00.000Z",
    },
  ],
  pendingCompanyIds: [],
};

export const fixturePrepareTx: PrepareTxResponse = {
  unsignedTx: {
    base64: "ZmFrZS1jcmVhdGUtY29uc29ydGl1bS10eA==",
    version: 0,
    blockhash: "11111111111111111111111111111111",
    lastValidBlockHeight: 250_000_000,
  },
  kind: "CREATE_CONSORTIUM",
  entityId: IDS.consortium,
};

export const fixturePreparePayment: PreparePaymentResponse = {
  ...fixturePrepareTx,
  kind: "DISTRIBUTE_PAYMENT",
  paymentId: IDS.payment,
  referenceHash: HASH_REF,
  amount: PAYMENT_AMOUNT,
  // 50.000 USDC, fee 50 bps, sin reserva → 45/35/20 de 49.750.
  preview: {
    feeBps: 50,
    reserveBps: 0,
    fee: "250000000",
    reserve: "0",
    distributable: "49750000000",
    shares: [
      {
        companyId: IDS.companyAndinos,
        wallet: WALLETS.andinos,
        shareBps: 4500,
        position: 0,
        amount: "22387500000",
      },
      {
        companyId: IDS.companyPuna,
        wallet: WALLETS.puna,
        shareBps: 3500,
        position: 1,
        amount: "17412500000",
      },
      {
        companyId: IDS.companyServicios,
        wallet: WALLETS.servicios,
        shareBps: 2000,
        position: 2,
        amount: "9950000000",
      },
    ],
  },
};

/** Pago de 50.000 USDC repartido 45/35/20. */
export const fixturePayments: ListPaymentsResponse = {
  items: [
    {
      id: IDS.payment,
      consortiumId: IDS.consortium,
      reference: "CERT-AGU-2026-001",
      referenceHash: HASH_REF,
      amount: PAYMENT_AMOUNT,
      feeAmount: "500000000", // 1%
      reserveAmount: "0",
      payerWallet: WALLETS.minera,
      status: "CONFIRMED",
      txSignature:
        "3mJr7AoUXk8pQvN2yL5wZ9bC1dE4fG6hI8jK0lM2nO4pQ6rS8tU0vW2xY4zA6bC",
      confirmedAt: "2026-03-18T17:45:00.000Z",
      shares: [
        {
          companyId: IDS.companyAndinos,
          legalName: "Transportes Andinos del Norte SRL",
          shareBps: 4500,
          amount: "22275000000",
          wallet: WALLETS.andinos,
        },
        {
          companyId: IDS.companyPuna,
          legalName: "Metalúrgica Puna SA",
          shareBps: 3500,
          amount: "17325000000",
          wallet: WALLETS.puna,
        },
        {
          companyId: IDS.companyServicios,
          legalName: "Servicios Mineros Jujeños SA",
          shareBps: 2000,
          amount: "9900000000",
          wallet: WALLETS.servicios,
        },
      ],
    },
  ],
};

export const fixtureConfirmTx: ConfirmTxResponse = {
  signature:
    "3mJr7AoUXk8pQvN2yL5wZ9bC1dE4fG6hI8jK0lM2nO4pQ6rS8tU0vW2xY4zA6bC",
  kind: "DISTRIBUTE_PAYMENT",
  entityId: IDS.payment,
  status: "CONFIRMED",
  slot: "312456789",
  blockTime: "2026-03-18T17:45:00.000Z",
  accounts: {
    consortium: WALLETS.consortium,
    payer: WALLETS.minera,
  },
};

export const fixtureVerify: VerifyResponse = {
  consortiumPda: WALLETS.consortium,
  name: "UTE Aguilar Transporte y Estructuras",
  tenderTitle: "Licitación 2026-042 · Servicio integral de transporte de mineral",
  status: "SEALED",
  fundTotal: "150000000000",
  localShareBps: 10000,
  contractHash: HASH_CONTRACT,
  deadlineAt: "2026-07-15T23:59:59.000Z",
  fundVault: "FvndVaut9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsG",
  bidGuaranteePolicy: "POL-AGU-2026-0042",
  txs: [
    {
      signature: "CreateTxSig1111111111111111111111111111111111111111111111111111",
      kind: "CREATE_CONSORTIUM",
      status: "CONFIRMED",
      verifiedAt: "2026-03-05T16:00:10.000Z",
    },
  ],
  members: [
    {
      wallet: WALLETS.andinos,
      shareBps: 4500,
      isLocalJujuy: true,
      cuitMasked: "30-XXXXXXXX-9",
      legalName: "Transportes Andinos del Norte SRL",
      signed: true,
      deposited: "67500000000",
    },
    {
      wallet: WALLETS.puna,
      shareBps: 3500,
      isLocalJujuy: true,
      cuitMasked: "30-XXXXXXXX-7",
      legalName: "Metalúrgica Puna SA",
      signed: true,
      deposited: "52500000000",
    },
    {
      wallet: WALLETS.servicios,
      shareBps: 2000,
      isLocalJujuy: true,
      cuitMasked: "33-XXXXXXXX-1",
      legalName: "Servicios Mineros Jujeños SA",
      signed: true,
      deposited: "30000000000",
    },
  ],
  chainVerified: true,
  lastReconciledAt: "2026-03-20T08:00:00.000Z",
  mismatches: 0,
};

export const fixtureFaucet: FaucetResponse = {
  wallet: WALLETS.user,
  sol: {
    status: "ok",
    signature: "FaucetSolSig111111111111111111111111111111111111111111111",
    amount: "1000000000",
  },
  usdc: {
    status: "ok",
    signature: "FaucetUsdcSig11111111111111111111111111111111111111111111",
    amount: "100000000000",
  },
};
