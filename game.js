// Lightning Slots - Game Logic

const SYMBOLS = ['🍒', '🍋', '🍀', '💎', '7️⃣'];
const SYMBOL_WEIGHTS = [30, 25, 20, 15, 10]; // Higher = more common

// Payouts (multiplier of bet)
const PAYOUTS = {
    '7️⃣7️⃣7️⃣': 50,
    '💎💎💎': 25,
    '🍀🍀🍀': 10,
    '🍋🍋🍋': 5,
    '🍒🍒🍒': 3,
};

// State
let balance = 1000000;
let bet = 100;
let isSpinning = false;

// DOM Elements
const balanceEl = document.getElementById('balance');
const betAmountEl = document.getElementById('bet-amount');
const spinBtn = document.getElementById('spin-btn');
const messageEl = document.getElementById('message');
const reels = [
    document.getElementById('reel1'),
    document.getElementById('reel2'),
    document.getElementById('reel3')
];

// Bet amounts
const BET_AMOUNTS = [10, 25, 50, 100, 250, 500, 1000, 5000, 10000];
let betIndex = 3; // Start at 100

// Weighted random symbol selection
function getRandomSymbol() {
    const totalWeight = SYMBOL_WEIGHTS.reduce((a, b) => a + b, 0);
    let random = Math.random() * totalWeight;

    for (let i = 0; i < SYMBOLS.length; i++) {
        random -= SYMBOL_WEIGHTS[i];
        if (random <= 0) {
            return SYMBOLS[i];
        }
    }
    return SYMBOLS[0];
}

// Format number with commas
function formatNumber(num) {
    return num.toLocaleString();
}

// Update display
function updateDisplay() {
    balanceEl.textContent = formatNumber(balance);
    betAmountEl.textContent = formatNumber(bet);
}

// Check for wins
function checkWin(results) {
    const combo = results.join('');

    // Check for exact 3-of-a-kind
    if (PAYOUTS[combo]) {
        return { multiplier: PAYOUTS[combo], type: 'jackpot' };
    }

    // Check for 2 cherries at start
    if (results[0] === '🍒' && results[1] === '🍒') {
        return { multiplier: 2, type: 'partial' };
    }

    return null;
}

// Spin animation for a single reel
function spinReel(reel, finalSymbol, delay) {
    return new Promise(resolve => {
        const symbolEl = reel.querySelector('.symbol');
        reel.classList.add('spinning');

        let spins = 0;
        const maxSpins = 10 + Math.floor(Math.random() * 5);

        const spinInterval = setInterval(() => {
            symbolEl.textContent = getRandomSymbol();
            spins++;

            if (spins >= maxSpins) {
                clearInterval(spinInterval);
                reel.classList.remove('spinning');
                symbolEl.textContent = finalSymbol;
                resolve();
            }
        }, 80);

        setTimeout(() => {
            // Start spinning after delay
        }, delay);
    });
}

// Main spin function
async function spin() {
    if (isSpinning) return;
    if (balance < bet) {
        messageEl.textContent = 'Not enough sats!';
        messageEl.className = 'message lose';
        return;
    }

    isSpinning = true;
    spinBtn.disabled = true;
    messageEl.textContent = '';
    messageEl.className = 'message';

    // Deduct bet
    balance -= bet;
    updateDisplay();

    // Generate results
    const results = [getRandomSymbol(), getRandomSymbol(), getRandomSymbol()];

    // Spin each reel with staggered timing
    await Promise.all([
        spinReel(reels[0], results[0], 0),
        new Promise(r => setTimeout(r, 200)).then(() => spinReel(reels[1], results[1], 0)),
        new Promise(r => setTimeout(r, 400)).then(() => spinReel(reels[2], results[2], 0))
    ]);

    // Check for win
    const win = checkWin(results);

    if (win) {
        const winAmount = bet * win.multiplier;
        balance += winAmount;
        updateDisplay();

        messageEl.textContent = `WIN! +${formatNumber(winAmount)} sats! (${win.multiplier}x)`;
        messageEl.className = 'message win';
    } else {
        messageEl.textContent = 'Try again!';
        messageEl.className = 'message lose';
    }

    isSpinning = false;
    spinBtn.disabled = false;

    // Check for game over
    if (balance <= 0) {
        messageEl.textContent = 'GAME OVER - No more sats!';
        messageEl.className = 'message lose';
        spinBtn.disabled = true;
    }
}

// Bet controls
document.getElementById('bet-up').addEventListener('click', () => {
    if (betIndex < BET_AMOUNTS.length - 1) {
        betIndex++;
        bet = BET_AMOUNTS[betIndex];
        updateDisplay();
    }
});

document.getElementById('bet-down').addEventListener('click', () => {
    if (betIndex > 0) {
        betIndex--;
        bet = BET_AMOUNTS[betIndex];
        updateDisplay();
    }
});

// Spin button
spinBtn.addEventListener('click', spin);

// Keyboard support
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        spin();
    }
});

// WebLN / Alby Integration
let webln = null;
let walletConnected = false;
const connectBtn = document.getElementById('connect-wallet');
const cashoutBtn = document.getElementById('cashout-btn');
const cashoutStatus = document.getElementById('cashout-status');
const walletStatus = document.getElementById('wallet-status');

async function connectWallet() {
    if (typeof window.webln === 'undefined') {
        alert('Alby wallet not detected!\n\nInstall from: https://getalby.com');
        window.open('https://getalby.com', '_blank');
        return;
    }

    try {
        await window.webln.enable();
        webln = window.webln;
        walletConnected = true;

        connectBtn.textContent = 'Wallet Connected';
        connectBtn.classList.add('connected');
        connectBtn.disabled = true;
        cashoutBtn.disabled = false;

        console.log('Alby wallet connected!');
    } catch (err) {
        console.error('Failed to connect wallet:', err);
        alert('Failed to connect to Alby. Please try again.');
    }
}

async function cashOut() {
    if (!walletConnected || balance <= 0) {
        cashoutStatus.textContent = 'Nothing to cash out!';
        return;
    }

    const amount = balance;
    cashoutStatus.textContent = `Requesting invoice for ${formatNumber(amount)} sats...`;

    try {
        // Ask user to create an invoice via their Alby wallet
        const invoice = await webln.makeInvoice({
            amount: amount,
            defaultMemo: `Lightning Slots cashout: ${formatNumber(amount)} sats`
        });

        cashoutStatus.innerHTML = `
            Invoice created for ${formatNumber(amount)} sats!<br>
            <small style="color: #f7931a;">To complete: you need a funded Lightning backend to pay this invoice.</small><br>
            <small style="word-break: break-all; color: #666;">${invoice.paymentRequest.substring(0, 40)}...</small>
        `;

        // In a real setup, you'd send this invoice to your backend:
        // await fetch('/api/payout', { method: 'POST', body: JSON.stringify({ invoice: invoice.paymentRequest }) });

        // For now, just log it
        console.log('Cashout invoice:', invoice.paymentRequest);

        // Reset balance after successful invoice creation
        // (In production, only reset after backend confirms payment)
        // balance = 0;
        // updateDisplay();

    } catch (err) {
        console.error('Cashout failed:', err);
        cashoutStatus.textContent = 'Cashout cancelled or failed. Try again.';
    }
}

connectBtn.addEventListener('click', connectWallet);
cashoutBtn.addEventListener('click', cashOut);

// Auto-detect Alby
window.addEventListener('load', () => {
    if (typeof window.webln !== 'undefined') {
        connectBtn.textContent = 'Connect Alby Wallet';
    } else {
        connectBtn.textContent = 'Get Alby Wallet';
    }
});

// Initialize
updateDisplay();
console.log('Lightning Slots loaded! Bank: 1,000,000 sats');
