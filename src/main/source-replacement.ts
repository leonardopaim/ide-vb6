import { randomUUID } from 'node:crypto'
import { open, rename, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export async function replaceSource(path: string, bytes: Buffer, check: () => Promise<void>): Promise<void> {
  const temporary = join(dirname(path), `.ide-vb-${randomUUID()}.tmp`)
  const file = await open(temporary, 'wx', 0o600)
  try {
    try {
      await file.writeFile(bytes)
      await file.sync()
    } finally {
      await file.close()
    }
    await check()
    await rename(temporary, path)
  } catch (error) {
    await unlink(temporary).catch(() => {
      // Keep the original error if Windows also denies removal of the temporary file.
    })
    throw error
  }
}
