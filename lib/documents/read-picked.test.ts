import assert from 'node:assert/strict';
import test from 'node:test';

import { readPickedBytes, type PickedFileReaders } from '@/lib/documents/read-picked';

function readers(overrides: Partial<PickedFileReaders> = {}): PickedFileReaders & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    bytes: async () => {
      calls.push('bytes');
      return Uint8Array.from([1, 2, 3]);
    },
    base64: async () => {
      calls.push('base64');
      return 'QQ==';
    },
    fetchBytes: async () => {
      calls.push('fetch');
      return Uint8Array.from([9]);
    },
    ...overrides,
  };
}

test('reads picker bytes when the file is not reported as existing', async () => {
  const source = readers();
  const bytes = await readPickedBytes({ uri: 'content://media/document/1', name: 'deed.pdf' }, source);
  assert.deepEqual([...bytes], [1, 2, 3]);
  assert.deepEqual(source.calls, ['bytes']);
});

test('reads base64 when the byte read is rejected', async () => {
  const source = readers({
    bytes: async () => {
      throw new Error("call to function 'ExponentFileSystem.copyAsync' has been rejected");
    },
  });
  const bytes = await readPickedBytes({ uri: 'file:///cache/deed.pdf', name: 'deed.pdf' }, source);
  assert.equal(new TextDecoder().decode(bytes), 'A');
});

test('does not copy the file before reading it', async () => {
  const source = readers({
    bytes: async () => {
      throw new Error('unreadable');
    },
    base64: async () => {
      throw new Error('unreadable');
    },
  });
  await assert.rejects(
    () => readPickedBytes({ uri: 'content://media/document/1', name: 'deed.pdf' }, source),
    (error: unknown) => error instanceof Error && error.message === 'Could not read the selected file',
  );
});

test('uses the web file bytes when the picker provides them', async () => {
  const source = readers();
  const file = new File([Uint8Array.from([7, 8])], 'note.txt', { type: 'text/plain' });
  const bytes = await readPickedBytes({ uri: 'blob:note', name: 'note.txt', file }, source);
  assert.deepEqual([...bytes], [7, 8]);
  assert.deepEqual(source.calls, []);
});
