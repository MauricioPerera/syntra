import { type Kysely, type Migration, type MigrationProvider, sql } from 'kysely';
import type { Database } from './types.js';

// Import all migrations statically
import * as m0001 from './migrations/0001_create_schemas.js';
import * as m0002 from './migrations/0002_create_vector_collections.js';

// Collect all migrations in order
const migrations: Record<string, Migration> = {
  '0001_create_schemas': m0001,
  '0002_create_vector_collections': m0002,
};

class StaticMigrationProvider implements MigrationProvider {
  async getMigrations(): Promise<Record<string, Migration>> {
    return migrations;
  }
}

export async function runMigrations(db: Kysely<Database>): Promise<void> {
  const { Migrator } = await import('kysely');

  const migrator = new Migrator({
    db,
    provider: new StaticMigrationProvider(),
  });

  const { error, results } = await migrator.migrateToLatest();

  if (results) {
    for (const result of results) {
      if (result.status === 'Success') {
        console.log(`  Migration "${result.migrationName}" applied successfully`);
      } else if (result.status === 'Error') {
        console.error(`  Migration "${result.migrationName}" failed`);
      }
    }
  }

  if (error) {
    console.error('Migration failed:', error);
    throw error;
  }

  if (results && results.length > 0) {
    console.log(`Applied ${results.length} migration(s)`);
  } else {
    console.log('Database is up to date');
  }
}
