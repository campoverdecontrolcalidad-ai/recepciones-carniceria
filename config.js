// ARCHIVO DE CONFIGURACIÓN: pegá acá la URL y la clave de Supabase UNA sola vez.
// Al actualizar index.html NO hace falta tocar este archivo. Vacío = modo solo local.
window.CONFIG = {
  DRIVE_URL: "https://script.google.com/macros/s/AKfycbzKHCiwbp_jGSMUdYQ7wyNHxQcdf985Cz0txgnlfCIP8lMdePUsMpyGUKKTLEAVNVfXXw/exec",
  SUPABASE_URL: "https://tvrgkcazgwsbntudbfsr.supabase.co",       
  SUPABASE_KEY: "sb_publishable_cyktPUcJHMaVcvSaPJcPzQ_o114cLaj",     
  USERS: {
    independencia: { n: "Independencia", p: "INDCV", role: "suc" },
    paunero:       { n: "Paunero",       p: "PAUCV", role: "suc" },
    arenales:      { n: "Arenales",      p: "ARECV", role: "suc" },
    sanmartin:     { n: "San Martín",    p: "SMCV",  role: "suc" },
    calidad:       { n: "Calidad",       p: "CALIDADCV", role: "cal" },
    administrador: { n: "Administrador", p: "ADMINCV", role: "adm" }   // NUEVO: pedido de carne
  }
};
