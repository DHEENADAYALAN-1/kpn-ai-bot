require('dotenv').config();
const supabase = require('./services/supabaseService');

async function inspectParcels() {
  const { data, error } = await supabase
    .from('parcels')
    .select('*')
    .limit(1);

  if (error) {
    console.error('Error:', error.message);
    return;
  }

  if (!data || data.length === 0) {
    console.log('No rows found in parcels table');
    return;
  }

  console.log('Full row:');
  console.log(data[0]);

  console.log('\nColumn names only:');
  console.log(Object.keys(data[0]));
}

inspectParcels();