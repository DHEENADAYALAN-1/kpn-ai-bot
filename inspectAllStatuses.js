require('dotenv').config();
const supabase = require('./services/supabaseService');

async function inspectAllStatuses() {
  const { data, error } = await supabase
    .from('parcels')
    .select('current_status')
    .limit(1000);

  if (error) {
    console.error('Error:', error.message);
    return;
  }

  const uniqueStatuses = [...new Set(data.map(row => row.current_status).filter(Boolean))];
  console.log('Statuses found:');
  console.log(uniqueStatuses);
}

inspectAllStatuses();