require('dotenv').config();
const supabase = require('./services/supabaseService');

async function testConnection() {
  console.log('Supabase URL loaded:', !!process.env.SUPABASE_URL);
  console.log('Supabase key loaded:', !!process.env.SUPABASE_KEY);

  const { data, error } = await supabase
    .from('branches')
    .select('*')
    .limit(3);

  if (error) {
    console.error('Supabase error:', error.message);
    return;
  }

  console.log('Sample rows from branches:', data);
}

testConnection();