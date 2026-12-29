import { GenericContainer } from 'testcontainers';
import { IMAGE, repo } from './postgres.js';

/**
 * Vitest global setup for the `int` project: builds the Postgres test image once, before any test file. Each file used to
 * build it for itself, many at a time on a clean CI runner, and one of those builds could end with no image. The second
 * try is for the package download inside the build.
 */
export async function setup() {
  const build = () => GenericContainer.fromDockerfile(repo('docker/postgres')).build(IMAGE, { deleteOnExit: false });
  try {
    await build();
  } catch (err) {
    console.warn('The Postgres test image did not build; trying once more.', err);
    await build();
  }
}
