import mongoose from 'mongoose';

// Exact fictional identities only. No general-purpose alternate login domain.
export function req91MockIdentity(email, role, env = process.env, connection = mongoose.connection) {
  if (env.NODE_ENV !== 'test' || env.REQ91_MOCK_WEBSITE !== 'enabled'
      || env.REQ91_LOCAL_PAY_NOW !== 'enabled' || env.REQ92_DEMO_MODE !== 'fictional-only'
      || !/^req92_demo_[a-z0-9_]{1,40}$/.test(env.REQ92_DEMO_DATABASE || '')) return false;
  const expected = `mongodb://127.0.0.1:27099/${env.REQ92_DEMO_DATABASE}?replicaSet=req92-isolated&directConnection=true`;
  if (env.MONGO_URI !== expected) return false;
  // Configuration alone is insufficient: never authorize a test-domain login
  // while disconnected or connected to a different database (including Atlas).
  // Startup/provisioning also verifies the replica-set and loopback server.
  if (connection?.readyState !== 1 || connection.host !== '127.0.0.1'
      || connection.port !== 27099 || connection.name !== env.REQ92_DEMO_DATABASE) return false;
  const identities = { ADVISOR: 'req91.advisor@test.local', COORDINATOR: 'req91.coordinator@test.local', STUDENT: 'req91.student@test.local' };
  return identities[role] === email?.trim().toLowerCase();
}
