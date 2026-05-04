require('dotenv').config();
const supabase = require('./services/supabaseService');

async function inspectTransactions() {
  const { data, error } = await supabase
    .from('financial_transactions')
    .select('*')
    .limit(1);

  if (error) {
    console.error('Error:', error.message);
    return;
  }

  if (!data || data.length === 0) {
    console.log('No rows found');
    return;
  }

  console.log('Full row:');
  console.log(data[0]);

  console.log('\nColumns:');
  console.log(Object.keys(data[0]));
}

inspectTransactions();