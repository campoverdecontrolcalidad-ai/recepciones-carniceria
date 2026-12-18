// ⚠ COPIA DE PRUEBA: apunta a la base "recepciones-prueba". Esta rama NUNCA se une a main.
// ARCHIVO DE CONFIGURACIÓN: pegá acá la URL y la clave de Supabase UNA sola vez.
// Al actualizar index.html NO hace falta tocar este archivo. Vacío = modo solo local.
window.CONFIG = {
  DRIVE_URL: "",
  SUPABASE_URL: "https://ajtqabvylzrzxafxbsql.supabase.co",       
  SUPABASE_KEY: "sb_publishable_BYsttKlumKwvCj7AcWLhGw_1fSRtieC",     
  USERS: {
    independencia: { n: "Independencia", p: "INDCV", role: "suc" },
    paunero:       { n: "Paunero",       p: "PAUCV", role: "suc" },
    arenales:      { n: "Arenales",      p: "ARECV", role: "suc" },
    sanmartin:     { n: "San Martín",    p: "SMCV",  role: "suc" },
    calidad:       { n: "Calidad",       p: "CALIDADCV", role: "cal" },
    administrador: { n: "Administrador", p: "ADMINCV", role: "adm" }   // NUEVO: pedido de carne
  }
};
