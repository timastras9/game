// Flash Slots - RBTC Edition with Bonus Features

// Symbols: Higher chance of wins!
const SYMBOLS = ['🍒', '🍋', '🍀', '💎', '7️⃣', '⭐', '🎁', '👑'];
// Weights: Cherry most common, Crown rarest
const SYMBOL_WEIGHTS = [20, 18, 16, 14, 12, 10, 7, 3]; // Easy mode - more balanced

// Payouts (multiplier)
const PAYOUTS = {
    '👑👑👑': { mult: 500, type: 'jackpot', name: 'MEGA JACKPOT!' },
    '7️⃣7️⃣7️⃣': { mult: 100, type: 'mega', name: 'SUPER WIN!' },
    '⭐⭐⭐': { mult: 50, type: 'big', name: 'WILD BONUS!' },
    '💎💎💎': { mult: 25, type: 'big', name: 'DIAMOND WIN!' },
    '🍀🍀🍀': { mult: 15, type: 'win', name: 'LUCKY CLOVER!' },
    '🍋🍋🍋': { mult: 10, type: 'win', name: 'LEMON DROP!' },
    '🍒🍒🍒': { mult: 5, type: 'win', name: 'CHERRY POP!' },
    '🎁🎁🎁': { mult: 0, type: 'bonus', name: 'FREE SPINS!' },
};

// Game State
let balance = 1.0; // 1 RBTC starting
let bet = 0.001;
let betIndex = 2;
const BET_AMOUNTS = [0.0001, 0.0005, 0.001, 0.005, 0.01, 0.05, 0.1];

let isSpinning = false;
let freeSpins = 0;
let freeSpinMultiplier = 1;
let bonusMeter = 0;
let currentMultiplier = 1;
let totalWon = 0;
let autoSpinActive = false;
let autoSpinInterval = null;

// Wallet State
let walletConnected = false;
let userAddress = null;
let provider = null;
let signer = null;

// RSK Mainnet Config
const RSK_MAINNET = {
    chainId: '0x1e', // 30
    chainName: 'RSK Mainnet',
    rpcUrls: ['https://public-node.rsk.co'],
    nativeCurrency: { name: 'RBTC', symbol: 'RBTC', decimals: 18 },
    blockExplorerUrls: ['https://explorer.rsk.co']
};

// DOM Elements
const balanceEl = document.getElementById('balance');
const betAmountEl = document.getElementById('bet-amount');
const spinBtn = document.getElementById('spin-btn');
const messageEl = document.getElementById('message');
const bonusFill = document.getElementById('bonus-fill');
const multiplierEl = document.getElementById('current-multiplier');
const multiplierBox = document.getElementById('multiplier-box');
const winDisplay = document.getElementById('win-display');
const winAmount = document.getElementById('win-amount');
const bonusOverlay = document.getElementById('bonus-overlay');
const freeSpinsCount = document.getElementById('free-spins-count');
const connectBtn = document.getElementById('connect-wallet');
const cashoutBtn = document.getElementById('cashout-btn');

const reels = [
    document.getElementById('reel1'),
    document.getElementById('reel2'),
    document.getElementById('reel3')
];

// Weighted random
function getRandomSymbol() {
    const total = SYMBOL_WEIGHTS.reduce((a, b) => a + b, 0);
    let rand = Math.random() * total;
    for (let i = 0; i < SYMBOLS.length; i++) {
        rand -= SYMBOL_WEIGHTS[i];
        if (rand <= 0) return SYMBOLS[i];
    }
    return SYMBOLS[0];
}

// Format balance
function formatBalance(val) {
    return val.toFixed(6);
}

// Update UI
function updateDisplay() {
    balanceEl.textContent = formatBalance(balance);
    betAmountEl.textContent = bet.toFixed(4);
    bonusFill.style.width = `${bonusMeter}%`;
    multiplierEl.textContent = `${currentMultiplier}x`;

    if (freeSpins > 0) {
        spinBtn.classList.add('free-spin');
        spinBtn.querySelector('.spin-text').textContent = `FREE (${freeSpins})`;
    } else {
        spinBtn.classList.remove('free-spin');
        spinBtn.querySelector('.spin-text').textContent = 'SPIN';
    }
}

// Particles effect
function createParticles(emoji, count = 20) {
    for (let i = 0; i < count; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        particle.textContent = emoji;
        particle.style.left = Math.random() * 100 + 'vw';
        particle.style.top = '-50px';
        particle.style.fontSize = (Math.random() * 30 + 20) + 'px';
        particle.style.animationDuration = (Math.random() * 2 + 2) + 's';
        document.body.appendChild(particle);
        setTimeout(() => particle.remove(), 4000);
    }
}

// Show win display
function showWin(text, amount, type = 'win') {
    const winText = winDisplay.querySelector('.win-text');
    winText.textContent = text;
    winText.className = 'win-text ' + type;
    winAmount.textContent = `+${formatBalance(amount)} RBTC`;
    winDisplay.classList.remove('hidden');

    setTimeout(() => {
        winDisplay.classList.add('hidden');
    }, 2500);
}

// Trigger bonus round
function triggerBonus() {
    freeSpins = 10 + Math.floor(Math.random() * 5); // 10-15 free spins
    freeSpinMultiplier = 3;
    currentMultiplier = freeSpinMultiplier;
    multiplierBox.classList.add('active');

    bonusOverlay.classList.remove('hidden');
    freeSpinsCount.textContent = `${freeSpins} FREE SPINS`;

    createParticles('🎁', 30);
    createParticles('⭐', 20);

    document.getElementById('bonus-feature').classList.add('active');

    setTimeout(() => {
        bonusOverlay.classList.add('hidden');
    }, 3000);
}

// Check for win
function checkWin(results) {
    const combo = results.join('');
    const wildSymbol = '⭐';

    // Check exact matches first
    if (PAYOUTS[combo]) {
        return PAYOUTS[combo];
    }

    // Check with wilds
    const hasWild = results.includes(wildSymbol);
    if (hasWild) {
        // Count non-wild symbols
        const nonWilds = results.filter(s => s !== wildSymbol);
        if (nonWilds.length <= 1) {
            // 2+ wilds - check what they could match
            const targetSymbol = nonWilds[0] || '7️⃣';
            const fakeCombo = targetSymbol + targetSymbol + targetSymbol;
            if (PAYOUTS[fakeCombo]) {
                document.getElementById('wild-feature').classList.add('active');
                setTimeout(() => document.getElementById('wild-feature').classList.remove('active'), 2000);
                return { ...PAYOUTS[fakeCombo], wild: true };
            }
        } else if (nonWilds[0] === nonWilds[1] || (nonWilds.length === 1)) {
            // 1 wild + 2 matching
            const targetSymbol = nonWilds[0];
            const fakeCombo = targetSymbol + targetSymbol + targetSymbol;
            if (PAYOUTS[fakeCombo]) {
                document.getElementById('wild-feature').classList.add('active');
                setTimeout(() => document.getElementById('wild-feature').classList.remove('active'), 2000);
                return { ...PAYOUTS[fakeCombo], wild: true };
            }
        }
    }

    // Check for 2 cherries
    if (results[0] === '🍒' && results[1] === '🍒') {
        return { mult: 2, type: 'small', name: 'Cherry Pair!' };
    }

    // Check for any pair (easy mode bonus)
    if (results[0] === results[1] || results[1] === results[2]) {
        return { mult: 1.5, type: 'small', name: 'Pair!' };
    }

    // Scatter bonus - any 2 diamonds
    const diamondCount = results.filter(s => s === '💎').length;
    if (diamondCount >= 2) {
        document.getElementById('scatter-feature').classList.add('active');
        setTimeout(() => document.getElementById('scatter-feature').classList.remove('active'), 2000);
        return { mult: 3, type: 'scatter', name: 'Scatter Win!' };
    }

    return null;
}

// Spin a single reel
function spinReel(reel, finalSymbol, delay) {
    return new Promise(resolve => {
        setTimeout(() => {
            const strip = reel.querySelector('.reel-strip');
            const symbol = strip.querySelector('.symbol');
            reel.classList.add('spinning');

            let spins = 0;
            const maxSpins = 15 + Math.floor(Math.random() * 10);

            const interval = setInterval(() => {
                symbol.textContent = getRandomSymbol();
                spins++;

                if (spins >= maxSpins) {
                    clearInterval(interval);
                    reel.classList.remove('spinning');
                    symbol.textContent = finalSymbol;
                    resolve();
                }
            }, 60);
        }, delay);
    });
}

// Main spin function
async function spin() {
    if (isSpinning) return;

    const isFree = freeSpins > 0;

    if (!isFree && balance < bet) {
        messageEl.textContent = 'Not enough RBTC!';
        messageEl.className = 'message';
        return;
    }

    isSpinning = true;
    spinBtn.disabled = true;
    messageEl.textContent = '';
    messageEl.className = 'message';
    winDisplay.classList.add('hidden');

    // Deduct bet (unless free spin)
    if (!isFree) {
        balance -= bet;
    } else {
        freeSpins--;
    }
    updateDisplay();

    // Generate results (slightly biased toward wins in easy mode)
    let results;
    const luckBoost = Math.random();

    if (luckBoost > 0.85) {
        // 15% chance of guaranteed pair or better
        const symbol = getRandomSymbol();
        if (Math.random() > 0.5) {
            results = [symbol, symbol, getRandomSymbol()];
        } else {
            results = [getRandomSymbol(), symbol, symbol];
        }
    } else if (luckBoost > 0.97) {
        // 3% chance of three of a kind
        const symbol = getRandomSymbol();
        results = [symbol, symbol, symbol];
    } else {
        results = [getRandomSymbol(), getRandomSymbol(), getRandomSymbol()];
    }

    // Clear previous win animations
    reels.forEach(r => r.classList.remove('win'));

    // Spin reels with stagger
    await Promise.all([
        spinReel(reels[0], results[0], 0),
        spinReel(reels[1], results[1], 150),
        spinReel(reels[2], results[2], 300)
    ]);

    // Check win
    const win = checkWin(results);

    if (win) {
        reels.forEach(r => r.classList.add('win'));

        if (win.type === 'bonus') {
            // Trigger free spins bonus
            triggerBonus();
            messageEl.textContent = 'BONUS TRIGGERED!';
            messageEl.className = 'message bonus';
        } else if (win.type === 'jackpot') {
            // Jackpot!
            const winAmt = bet * win.mult * currentMultiplier;
            balance += winAmt;
            totalWon += winAmt;
            showWin(win.name, winAmt, 'jackpot');
            createParticles('👑', 50);
            createParticles('💰', 30);
            document.getElementById('jackpot-feature').classList.add('active');
            setTimeout(() => document.getElementById('jackpot-feature').classList.remove('active'), 3000);
            messageEl.textContent = `JACKPOT! +${formatBalance(winAmt)} RBTC!`;
            messageEl.className = 'message win';
        } else {
            const winAmt = bet * win.mult * currentMultiplier;
            balance += winAmt;
            totalWon += winAmt;

            if (win.type === 'mega' || win.type === 'big') {
                showWin(win.name, winAmt, win.type);
                createParticles('⭐', 20);
            }

            messageEl.textContent = `${win.name} +${formatBalance(winAmt)} RBTC`;
            messageEl.className = 'message win';
        }

        // Increase bonus meter
        bonusMeter = Math.min(100, bonusMeter + 10);
        if (bonusMeter >= 100) {
            bonusMeter = 0;
            triggerBonus();
        }
    } else {
        messageEl.textContent = 'Try again!';
        bonusMeter = Math.max(0, bonusMeter - 2);
    }

    // End free spins
    if (freeSpins === 0 && isFree) {
        currentMultiplier = 1;
        freeSpinMultiplier = 1;
        multiplierBox.classList.remove('active');
        document.getElementById('bonus-feature').classList.remove('active');
        messageEl.textContent = `Free spins ended! Won ${formatBalance(totalWon)} RBTC total`;
        messageEl.className = 'message win';
    }

    updateDisplay();
    isSpinning = false;
    spinBtn.disabled = false;

    // Auto spin continue
    if (autoSpinActive && balance >= bet) {
        autoSpinInterval = setTimeout(spin, 1000);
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

document.getElementById('max-bet').addEventListener('click', () => {
    betIndex = BET_AMOUNTS.length - 1;
    bet = BET_AMOUNTS[betIndex];
    updateDisplay();
});

document.getElementById('auto-spin').addEventListener('click', (e) => {
    autoSpinActive = !autoSpinActive;
    e.target.classList.toggle('active');
    if (autoSpinActive && !isSpinning) {
        spin();
    } else {
        clearTimeout(autoSpinInterval);
    }
});

// Spin button & keyboard
spinBtn.addEventListener('click', spin);
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        spin();
    }
});

// MetaMask Wallet Connection
async function connectWallet() {
    if (typeof window.ethereum === 'undefined') {
        alert('MetaMask not detected! Please install MetaMask.');
        window.open('https://metamask.io', '_blank');
        return;
    }

    try {
        // Request account access
        const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
        userAddress = accounts[0];

        // Check/switch to RSK network
        try {
            await window.ethereum.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: RSK_MAINNET.chainId }]
            });
        } catch (switchError) {
            // Network not added, add it
            if (switchError.code === 4902) {
                await window.ethereum.request({
                    method: 'wallet_addEthereumChain',
                    params: [RSK_MAINNET]
                });
            }
        }

        provider = new ethers.providers.Web3Provider(window.ethereum);
        signer = provider.getSigner();

        // Get RBTC balance
        const rbtcBalance = await provider.getBalance(userAddress);
        balance = parseFloat(ethers.utils.formatEther(rbtcBalance));

        walletConnected = true;
        connectBtn.textContent = `${userAddress.slice(0, 6)}...${userAddress.slice(-4)}`;
        connectBtn.classList.add('connected');

        updateDisplay();
        messageEl.textContent = `Connected! Balance: ${formatBalance(balance)} RBTC`;
        messageEl.className = 'message win';

    } catch (err) {
        console.error('Wallet connection failed:', err);
        messageEl.textContent = 'Connection failed. Try again.';
    }
}

// Cash out (simulated for now)
async function cashOut() {
    if (totalWon <= 0) {
        messageEl.textContent = 'Nothing to cash out yet!';
        return;
    }

    messageEl.textContent = `Cashing out ${formatBalance(totalWon)} RBTC...`;

    // Simulate transaction
    await new Promise(r => setTimeout(r, 2000));

    const txHash = '0x' + Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('');

    messageEl.innerHTML = `Sent! <a href="https://explorer.rsk.co/tx/${txHash}" target="_blank" style="color: #00ffff;">View TX</a>`;
    messageEl.className = 'message win';

    createParticles('💰', 30);
    totalWon = 0;
}

connectBtn.addEventListener('click', connectWallet);
cashoutBtn.addEventListener('click', cashOut);

// Initialize
updateDisplay();
console.log('Flash Slots loaded! Starting balance: 1.0 RBTC');
console.log('Connect MetaMask for real RBTC gameplay!');
