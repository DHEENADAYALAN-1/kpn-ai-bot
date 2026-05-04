require('dotenv').config();
const supabase = require('./services/supabaseService');

async function inspectBranches() {
  const { data, error } = await supabase
    .from('branches')
    .select('*')
    .limit(1);

  if (error) {
    console.error('Error:', error.message);
    return;
  }

  if (!data || data.length === 0) {
    console.log('No rows found in branches table');
    return;
  }

  console.log('Full row:');
  console.log(data[0]);

  console.log('\nColumn names only:');
  console.log(Object.keys(data[0]));
}

inspectBranches();