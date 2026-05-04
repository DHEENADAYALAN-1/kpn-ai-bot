require('dotenv').config();
const supabase = require('./services/supabaseService');

async function inspectStatuses() {
  const { data, error } = await supabase
    .from('parcels')
    .select('current_status')
    .limit(50);

  if (error) {
    console.error('Error:', error.message);
    return;
  }

  const uniqueStatuses = [...new Set(data.map(row => row.current_status))];
  console.log('Statuses found:', uniqueStatuses);
}

inspectStatuses();