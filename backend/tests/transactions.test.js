const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { startReplicaSet, assertLocalReplicaSetUri } = require('./helpers/replicaSet');

async function withReplicaSet(t) {
  const replicaSet = await startReplicaSet();
  t.after(async () => {
    await replicaSet.stop();
    assert.equal(replicaSet.isStopped(), true);
    assert.equal(mongoose.connection.readyState, 0);
  });
  return replicaSet;
}

function createProbeModel() {
  const modelName = `TransactionProbe_${process.pid}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const schema = new mongoose.Schema({ value: { type: String, required: true } }, { versionKey: false });
  return mongoose.model(modelName, schema);
}

test('replica-set transaction commits inserted documents', async (t) => {
  await withReplicaSet(t);
  const Probe = createProbeModel();
  await Probe.createCollection();
  const session = await mongoose.startSession();
  const id = new mongoose.Types.ObjectId();

  try {
    session.startTransaction();
    await Probe.create([{ _id: id, value: 'committed' }], { session });
    await session.commitTransaction();
  } finally {
    if (session.inTransaction()) await session.abortTransaction();
    await session.endSession();
  }

  assert.equal((await Probe.findById(id)).value, 'committed');
});

test('replica-set transaction abort rolls back inserted documents', async (t) => {
  await withReplicaSet(t);
  const Probe = createProbeModel();
  await Probe.createCollection();
  const session = await mongoose.startSession();
  const id = new mongoose.Types.ObjectId();

  try {
    session.startTransaction();
    await Probe.create([{ _id: id, value: 'rolled back' }], { session });
    await session.abortTransaction();
  } finally {
    if (session.inTransaction()) await session.abortTransaction();
    await session.endSession();
  }

  assert.equal(await Probe.findById(id), null);
});

test('replica-set test URI is local and isolated from configured database URIs', async (t) => {
  const replicaSet = await withReplicaSet(t);
  assertLocalReplicaSetUri(replicaSet.uri);
  assert.match(replicaSet.dbName, /^dineflow_tx_test_/);
  assert.equal(mongoose.connection.name, replicaSet.dbName);

  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName);
  assert.equal(hello.isWritablePrimary, true);
});

test('replica-set cleanup runs when test work fails', async () => {
  let replicaSet;
  await assert.rejects(async () => {
    replicaSet = await startReplicaSet();
    try {
      throw new Error('simulated test failure');
    } finally {
      await replicaSet.stop();
    }
  }, /simulated test failure/);

  assert.equal(replicaSet.isStopped(), true);
  assert.equal(mongoose.connection.readyState, 0);
});
