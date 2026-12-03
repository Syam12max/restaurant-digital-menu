const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

function assertLocalReplicaSetUri(uri) {
  const parsed = new URL(uri);
  const hosts = parsed.host.split(',');
  if (!hosts.length || hosts.some((host) => {
    const hostname = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
    return hostname !== '127.0.0.1' && hostname !== 'localhost' && hostname !== '::1';
  })) {
    throw new Error('Replica-set tests may connect only to a local MongoDB host');
  }
  if (!parsed.searchParams.has('replicaSet')) {
    throw new Error('Replica-set tests require a replicaSet URI');
  }
}

async function startReplicaSet({ dbName = `dineflow_tx_test_${process.pid}_${crypto.randomUUID()}` } = {}) {
  if (mongoose.connection.readyState !== 0) {
    throw new Error('Replica-set test helper requires a disconnected Mongoose connection');
  }

  const replicaSet = await MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      name: `dineflow-test-${crypto.randomUUID()}`,
      storageEngine: 'wiredTiger',
    },
  });

  let connected = false;
  let stopped = false;
  try {
    const uri = replicaSet.getUri();
    assertLocalReplicaSetUri(uri);
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
    connected = true;

    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) {
      throw new Error('The isolated MongoDB server did not become a writable replica-set primary');
    }

    return {
      uri,
      dbName,
      async stop() {
        if (stopped) return;
        stopped = true;
        let cleanupError;
        if (connected && mongoose.connection.readyState !== 0) {
          try {
            await mongoose.connection.dropDatabase();
          } catch (error) {
            cleanupError = error;
          }
          try {
            await mongoose.disconnect();
          } catch (error) {
            cleanupError ||= error;
          }
        }
        try {
          await replicaSet.stop();
        } catch (error) {
          cleanupError ||= error;
        }
        if (cleanupError) throw cleanupError;
      },
      isStopped() {
        return stopped;
      },
    };
  } catch (error) {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect().catch(() => {});
    await replicaSet.stop().catch(() => {});
    throw error;
  }
}

module.exports = { startReplicaSet, assertLocalReplicaSetUri };
