use anchor_lang::prelude::*;

#[error_code]
pub enum ConsortiumError {
    #[msg("No autorizado")]
    Unauthorized,
    #[msg("Attester inválido")]
    InvalidAttester,
    #[msg("La attestation está revocada")]
    AttestationRevoked,
    #[msg("La attestation está vencida")]
    AttestationExpired,
    #[msg("La attestation no corresponde al miembro")]
    AttestationMismatch,
    #[msg("Demasiados miembros")]
    TooManyMembers,
    #[msg("Se requieren al menos dos miembros")]
    TooFewMembers,
    #[msg("Miembro duplicado")]
    DuplicateMember,
    #[msg("Shares inválidos")]
    InvalidShares,
    #[msg("El cupo local debe ser al menos 30%")]
    InsufficientLocalShare,
    #[msg("El creador debe ser miembro")]
    CreatorNotMember,
    #[msg("Deadline inválido")]
    InvalidDeadline,
    #[msg("Estado inválido")]
    InvalidStatus,
    #[msg("Deadline vencido")]
    DeadlinePassed,
    #[msg("Deadline aún no alcanzado")]
    DeadlineNotReached,
    #[msg("El miembro ya firmó")]
    AlreadySigned,
    #[msg("El miembro no firmó")]
    NotSigned,
    #[msg("No es miembro")]
    NotMember,
    #[msg("Token account inválida")]
    InvalidTokenAccount,
    #[msg("Monto inválido")]
    InvalidAmount,
    #[msg("Hash inválido")]
    InvalidHash,
    #[msg("El fee máximo es 100 bps (1%)")]
    FeeTooHigh,
    #[msg("Overflow aritmético")]
    MathOverflow,
    #[msg("La reserva máxima es 3000 bps (30%)")]
    ReserveTooHigh,
    #[msg("Reserva insuficiente")]
    InsufficientReserve,
    #[msg("Demasiados destinatarios de gastos")]
    TooManyPayees,
    #[msg("Destinatario de gastos duplicado")]
    DuplicatePayee,
    #[msg("Faltan destinatarios para la reserva")]
    MissingPayees,
    #[msg("Destinatario no permitido")]
    PayeeNotAllowed,
}
