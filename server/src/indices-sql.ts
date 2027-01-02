// Índices del programa. SQLite indexa solo las claves primarias y los UNIQUE: una clave
// foránea sin índice hace que cada lectura (y cada borrado en cascada) recorra la tabla entera,
// y eso crece con cada semana cargada. Acá están los que usa alguna consulta; una columna nueva
// por la que se filtre o se junte va en esta lista.
//
// Módulo aparte para que db.ts y el setup de tests creen los mismos (igual que e1rm-sql.ts).
export const INDICES_SQL = `
  CREATE INDEX IF NOT EXISTS idx_program_days_week     ON program_days(week_id);
  CREATE INDEX IF NOT EXISTS idx_program_exercises_day ON program_exercises(day_id);
  CREATE INDEX IF NOT EXISTS idx_program_exercises_exercise ON program_exercises(exercise_id);
  CREATE INDEX IF NOT EXISTS idx_program_sets_exercise ON program_sets(program_exercise_id);
`;
