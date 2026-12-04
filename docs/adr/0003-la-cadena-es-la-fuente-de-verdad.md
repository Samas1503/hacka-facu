# La cadena es la fuente de verdad del estado financiero

Para todo estado financiero (firmas, aportes al Fondo Común, Cobros, reembolsos) manda Solana: la base de datos solo cambia después de verificar la transacción en el RPC, y la reconciliación corrige la base, nunca la cadena. Si difiere un hash, se trata como alerta (manipulación off-chain o bug), no como algo a sincronizar.
