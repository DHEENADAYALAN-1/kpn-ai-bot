const express = require('express');
require('dotenv').config();

const generateExcel = require('./utils/excelGenerator');
const supabase = require('./services/supabaseService');

const app = express();
const PORT = 3000;
const BUSINESS_TIME_ZONE = 'Asia/Kolkata';
const BOOKING_REPORT_LIMIT = 500;
const PARCEL_SELECT = `
  lr_number,
  booking_datetime,
  sender_phone,
  recipient_phone,
  number_of_items,
  weight,
  current_status,
  payment_mode,
  total_amount,
  base_price,
  sender_branch_id,
  delivery_branch_id,
  sender_branch:branches!parcels_sender_branch_id_fkey(name),
  delivery_branch:branches!parcels_delivery_branch_id_fkey(name)
`;

function getBusinessDate(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const baseDate = new Date(Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day) + offsetDays
  ));

  return baseDate.toISOString().split('T')[0];
}

function getBusinessDateRange(offsetDays = 0) {
  return {
    date: getBusinessDate(offsetDays),
    nextDate: getBusinessDate(offsetDays + 1)
  };
}

function formatMoney(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount || 0));
}

function toNumber(value) {
  return Number(value || 0);
}

function sumRows(rows, key) {
  return (rows || []).reduce((sum, row) => sum + toNumber(row[key]), 0);
}

function normalizeQuestion(question) {
  return String(question || '').trim().toLowerCase();
}

function formatDateTime(value) {
  if (!value) {
    return { date: '', time: '' };
  }

  const bookingDate = new Date(value);

  return {
    date: value.split('T')[0],
    time: Number.isNaN(bookingDate.getTime())
      ? ''
      : bookingDate.toLocaleTimeString('en-IN', {
          timeZone: BUSINESS_TIME_ZONE,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        })
  };
}

function mapBookingReportRow(row) {
  const booking = formatDateTime(row.booking_datetime);

  return {
    "LR Number": row.lr_number || '',
    "Booking Date": booking.date,
    "Booking Time": booking.time,
    "From Branch": row.sender_branch?.name || row.sender_branch_id || '',
    "To Branch": row.delivery_branch?.name || row.delivery_branch_id || '',
    "Sender Phone": row.sender_phone || '',
    "Recipient Phone": row.recipient_phone || '',
    "Base Amount": row.base_price || 0,
    "Total Amount": row.total_amount || 0,
    "Items": row.number_of_items || 0,
    "Weight": row.weight || '',
    "Status": row.current_status || '',
    "Payment Mode": row.payment_mode || ''
  };
}

async function fetchBookingReportData() {
  const { data, error } = await supabase
    .from('parcels')
    .select(PARCEL_SELECT)
    .order('booking_datetime', { ascending: false })
    .limit(BOOKING_REPORT_LIMIT);

  if (error) {
    throw error;
  }

  return (data || []).map(mapBookingReportRow);
}

async function countParcelsByStatus(statuses) {
  let query = supabase
    .from('parcels')
    .select('*', { count: 'exact', head: true });

  query = statuses.length === 1
    ? query.eq('current_status', statuses[0])
    : query.in('current_status', statuses);

  const { count, error } = await query;

  if (error) {
    throw error;
  }

  return count || 0;
}

async function countDeliveredForDate(offsetDays = 0) {
  const { date, nextDate } = getBusinessDateRange(offsetDays);
  const { count, error } = await supabase
    .from('parcels')
    .select('*', { count: 'exact', head: true })
    .eq('current_status', 'Delivered')
    .gte('actual_delivery_date', `${date}T00:00:00+05:30`)
    .lt('actual_delivery_date', `${nextDate}T00:00:00+05:30`);

  if (error) {
    throw error;
  }

  return count || 0;
}

async function getApprovedExpenseForDate(offsetDays = 0) {
  const date = getBusinessDate(offsetDays);
  const { data, error } = await supabase
    .from('expenses')
    .select('amount')
    .eq('expense_date', date)
    .eq('approval_status', 'Approved');

  if (error) {
    throw error;
  }

  return sumRows(data, 'amount');
}

async function getApprovedRevenueForDate(offsetDays = 0) {
  const date = getBusinessDate(offsetDays);
  const { data, error } = await supabase
    .from('financial_transactions')
    .select('amount')
    .eq('transaction_date', date)
    .eq('approval_status', 'Approved')
    .eq('entry_type', 'CREDIT');

  if (error) {
    throw error;
  }

  return sumRows(data, 'amount');
}

async function sendBookingReport(res) {
  const reportData = await fetchBookingReportData();
  const fileName = `booking_report_${getBusinessDate()}.xlsx`;
  await generateExcel(reportData, fileName, res);
}

app.get('/', (req, res) => {
  res.send(`
  <html>
  <head>
    <title>KPN AI Assistant</title>
    <style>
      body {
        font-family: Arial, sans-serif;
        margin: 0;
        min-height: 100vh;
        background:
          radial-gradient(circle at top left, rgba(255,165,0,0.35), transparent 25%),
          radial-gradient(circle at bottom right, rgba(76,175,80,0.35), transparent 25%),
          linear-gradient(135deg, #f7fff1, #e8f7dc);
      }

      .container {
        max-width: 1100px;
        margin: 45px auto;
        background: rgba(255,255,255,0.92);
        padding: 35px;
        border-radius: 22px;
        box-shadow: 0 15px 35px rgba(0,0,0,0.15);
        text-align: center;
        border: 1px solid #d6efc7;
      }

      h1 {
        font-size: 46px;
        margin-bottom: 8px;
        color: #1b5e20;
      }

      .tagline {
        font-size: 22px;
        font-weight: bold;
        color: #2e7d32;
      }

      p {
        color: #555;
      }

      .search {
        margin: 30px 0;
        display: flex;
        justify-content: center;
        gap: 12px;
      }

      input {
        width: 70%;
        padding: 16px;
        border-radius: 12px;
        border: 1px solid #b8d8aa;
        font-size: 16px;
      }

      button {
        padding: 16px 28px;
        border: none;
        border-radius: 12px;
        background: #43a047;
        color: white;
        font-size: 16px;
        font-weight: bold;
        cursor: pointer;
      }

      button:hover {
        background: #2e7d32;
      }

      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 18px;
        margin-top: 30px;
      }

      .card {
        background: #ffffff;
        border: 1px solid #d9edc9;
        padding: 22px;
        border-radius: 16px;
        text-decoration: none;
        color: #1b1b1b;
        font-weight: bold;
        box-shadow: 0 8px 18px rgba(0,0,0,0.08);
        transition: 0.2s;
      }

      .card:hover {
        transform: translateY(-4px);
        background: #f1ffe8;
      }

      .icon {
        font-size: 30px;
        display: block;
        margin-bottom: 10px;
      }

      .report {
        background: linear-gradient(135deg, #43a047, #1b5e20);
        color: white;
      }

      .footer {
        margin-top: 35px;
        display: flex;
        justify-content: center;
        gap: 30px;
        flex-wrap: wrap;
        color: #2e7d32;
        font-weight: bold;
      }
    </style>
  </head>

  <body>
    <div class="container">
      <h1>🍎 KPN AI Assistant</h1>
      <div class="tagline">Fresh Insights. Smarter Decisions.</div>
      <p>Ask business questions instantly for KPN operations</p>

      <div class="search">
        <input id="question" placeholder="e.g. how many parcels delivered today">
        <button onclick="ask()">Ask</button>
      </div>

      <div class="grid">
        <a class="card" href="/ask?phone=6379618492&question=status summary">
          <span class="icon">📊</span>Status Summary
        </a>

        <a class="card" href="/ask?phone=6379618492&question=revenue today">
          <span class="icon">📈</span>Revenue Today
        </a>

        <a class="card" href="/ask?phone=6379618492&question=revenue yesterday">
          <span class="icon">💰</span>Revenue Yesterday
        </a>

        <a class="card" href="/ask?phone=6379618492&question=expense today">
          <span class="icon">🧾</span>Expense Today
        </a>

        <a class="card" href="/ask?phone=6379618492&question=how many parcels delivered today">
          <span class="icon">🚚</span>Delivered Today
        </a>

        <a class="card" href="/ask?phone=6379618492&question=how many parcels are booked">
          <span class="icon">📦</span>Booked Parcels
        </a>

        <a class="card" href="/ask?phone=6379618492&question=how many parcels are in transit">
          <span class="icon">🚛</span>In Transit Parcels
        </a>

        <a class="card" href="/ask?phone=6379618492&question=to be delivered">
          <span class="icon">📍</span>To Be Delivered
        </a>

        <a class="card report" href="/ask?phone=6379618492&question=booking report">
          <span class="icon">⬇️</span>Download Booking Report
        </a>
      </div>

      <div class="footer">
        <span>🌿 Fresh Data</span>
        <span>🔐 Secure Access</span>
        <span>⚡ Smart Answers</span>
        <span>🍊 KPN Fresh</span>
      </div>
    </div>

    <script>
      function ask() {
        const q = document.getElementById('question').value;
        if (!q) return alert('Enter a question');
        window.location.href = \`/ask?phone=6379618492&question=\${encodeURIComponent(q)}\`;
      }
    </script>
  </body>
  </html>
  `);
});

app.get('/report', async (req, res) => {
  const reportType = normalizeQuestion(req.query.type);

  if (reportType !== 'booking') {
    return res.status(400).send('Invalid report type');
  }

  try {
    return await sendBookingReport(res);
  } catch (err) {
    console.error(err);
    return res.status(500).send('Server error while generating report');
  }
});

app.get('/ask', async (req, res) => {
  const phone = req.query.phone;
  const question = req.query.question;

  if (!phone || phone !== process.env.TEST_PHONE) {
    return res.status(403).json({ error: 'Unauthorized number' });
  }

  if (!question) {
    return res.status(400).json({ error: 'Question is required' });
  }

  try {
    const lowerQuestion = normalizeQuestion(question);

    if (lowerQuestion.includes('booking report')) {
      return await sendBookingReport(res);
    }

    if (
      lowerQuestion.includes('status summary') ||
      lowerQuestion.includes('summary') ||
      lowerQuestion.includes('dashboard')
    ) {
      const [
        bookedCount,
        inTransitCount,
        deliveredTodayCount,
        pendingDeliveryCount,
        revenueToday,
        expenseToday
      ] = await Promise.all([
        countParcelsByStatus(['Booked']),
        countParcelsByStatus(['Loaded']),
        countDeliveredForDate(0),
        countParcelsByStatus(['Loaded']),
        getApprovedRevenueForDate(0),
        getApprovedExpenseForDate(0)
      ]);

      return res.json({
        question,
        answer:
          `Status Summary (${getBusinessDate()}):\n` +
          `Booked Parcels: ${bookedCount}\n` +
          `In Transit: ${inTransitCount}\n` +
          `Delivered Today: ${deliveredTodayCount}\n` +
          `Pending Delivery: ${pendingDeliveryCount}\n` +
          `Approved Revenue Today: ${formatMoney(revenueToday)}\n` +
          `Approved Expense Today: ${formatMoney(expenseToday)}`
      });
    }

    if (
      lowerQuestion.includes('delivered today') ||
      lowerQuestion.includes('delivered parcels today') ||
      lowerQuestion.includes('parcels delivered today')
    ) {
      const count = await countDeliveredForDate(0);

      return res.json({
        question,
        answer: `${count} parcels were delivered today (${getBusinessDate()}).`
      });
    }

    if (
      lowerQuestion.includes('booked parcels') ||
      lowerQuestion.includes('parcels are booked') ||
      lowerQuestion.includes('how many parcels are booked') ||
      lowerQuestion === 'booked'
    ) {
      const count = await countParcelsByStatus(['Booked']);

      return res.json({
        question,
        answer: `${count} parcels are currently booked and waiting for the next movement.`
      });
    }

    if (
      lowerQuestion.includes('in transit') ||
      lowerQuestion.includes('transit parcels') ||
      lowerQuestion.includes('loaded parcels')
    ) {
      const count = await countParcelsByStatus(['Loaded']);

      return res.json({
        question,
        answer: `${count} parcels are currently in transit.`
      });
    }

    if (
      lowerQuestion.includes('to be delivered') ||
      lowerQuestion.includes('pending delivery') ||
      lowerQuestion.includes('deliver pending')
    ) {
      const count = await countParcelsByStatus(['Loaded']);

      return res.json({
        question,
        answer: `${count} parcels are pending delivery.`
      });
    }

    if (
      lowerQuestion.includes('expense today') ||
      lowerQuestion.includes("today's expense") ||
      lowerQuestion.includes('today expense')
    ) {
      const totalExpense = await getApprovedExpenseForDate(0);

      return res.json({
        question,
        answer: totalExpense === 0
          ? 'No approved expenses recorded for today.'
          : `Today's approved expense is ${formatMoney(totalExpense)}.`
      });
    }

    if (
      lowerQuestion.includes('revenue today') ||
      lowerQuestion.includes("today's revenue") ||
      lowerQuestion.includes('today revenue') ||
      lowerQuestion.includes('money made today')
    ) {
      const totalRevenue = await getApprovedRevenueForDate(0);

      return res.json({
        question,
        answer: totalRevenue === 0
          ? 'No approved revenue recorded for today.'
          : `Today's approved revenue is ${formatMoney(totalRevenue)}.`
      });
    }

    if (
      lowerQuestion.includes('revenue yesterday') ||
      lowerQuestion.includes("yesterday's revenue") ||
      lowerQuestion.includes('yesterday revenue')
    ) {
      const totalRevenue = await getApprovedRevenueForDate(-1);

      return res.json({
        question,
        answer: totalRevenue === 0
          ? 'No approved revenue recorded for yesterday.'
          : `Yesterday's approved revenue was ${formatMoney(totalRevenue)}.`
      });
    }

    return res.json({
      question,
      answer: 'Sorry, I do not support that query yet.'
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error while answering query' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
