import mongoose from 'mongoose';

// This entry path deliberately accepts no MongoDB URI and never loads .env.
export function req92DemoConfig(env = process.env) {
  if (!['development', 'test'].includes(env.NODE_ENV) || env.REQ92_DEMO_MODE !== 'fictional-only'
      || !/^req92_demo_[a-z0-9_]{1,40}$/.test(env.REQ92_DEMO_DATABASE || '')) {
    throw new Error('Explicit non-production fictional-only mode and a dedicated req92_demo_ database are required.');
  }
  return { database: env.REQ92_DEMO_DATABASE, datasetId: env.REQ92_DEMO_DATABASE };
}

export async function verifyReq92DemoDatabase(connection, config) {
  if (connection !== mongoose.connection || connection.host !== '127.0.0.1' || connection.port !== 27099 || connection.name !== config.database
      || !/^req92_demo_[a-z0-9_]{1,40}$/.test(config.database) || config.datasetId !== config.database) {
    throw new Error('Demo database isolation check failed.');
  }
  const admin = connection.db.admin();
  const hello = await admin.command({ hello: 1 });
  const options = await admin.command({ getCmdLineOpts: 1 });
  if (hello.setName !== 'req92-isolated' || !hello.isWritablePrimary
      || options.parsed?.net?.bindIp !== '127.0.0.1') throw new Error('An isolated loopback demo replica set is required.');
}
