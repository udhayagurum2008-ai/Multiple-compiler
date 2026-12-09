import type { LanguagePlugin } from '../../types/ide';
import SqlWorker from '../../workers/sqlWorker?worker&inline';
import { runManagedWorker } from '../workerRunner';

export const sqlPlugin: LanguagePlugin = {
  id: 'sql',
  name: 'SQL (SQLite)',
  shortName: 'SQL',
  extension: '.sql',
  packId: 'sql',
  defaultFileName: 'query.sql',
  defaultCode: `CREATE TABLE students (
    roll_no INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    branch TEXT NOT NULL,
    marks INTEGER NOT NULL
);

INSERT INTO students VALUES
    (101, 'Uday Guru', 'CSE', 94),
    (102, 'Ananya Rao', 'ECE', 89),
    (103, 'Karthik M', 'CSE', 91),
    (104, 'Meera Nair', 'MECH', 86);

SELECT roll_no, name, branch, marks
FROM students
ORDER BY marks DESC;
`,
  run: (req) =>
    runManagedWorker({
      createWorker: () => new SqlWorker(),
      poolKey: 'sql',
      payload: {
        code: req.code,
        compileOnly: req.compileOnly,
        origin: window.location.origin,
      },
      req,
      compileWarmupGraceSec: 10,
    }),
};
