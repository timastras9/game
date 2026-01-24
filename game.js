// Flash Slots - RBTC Edition with Smart Contract Integration

// Contract ABI (key functions only)
const FLASH_SLOTS_ABI = [
    "function houseBank() view returns (uint256)",
    "function flashLoanSpin(uint256 loanAmount, uint256 betAmount, uint256 numSpins) external",
    "function spin() external payable",
    "function deposit() external payable",
    "function getHouseBank() external view returns (uint256)",
    "event Spin(address indexed player, uint256 bet, uint8[3] result, uint256 payout)",
    "event FlashLoan(address indexed borrower, uint256 amount, uint256 fee)"
];

// Contract address (update after deployment)
let CONTRACT_ADDRESS = localStorage.getItem('flashSlotsContract') || '';

// Symbols
const SYMBOLS = ['🍒', '🍋', '🍀', '💎', '7️⃣', '⭐', '🎁', '👑'];
const SYMBOL_MAP = { 0: '🍒', 1: '🍋', 2: '🍀', 3: '💎', 4: '7️⃣', 5: '⭐', 6: '🎁', 7: '👑' };
const SYMBOL_WEIGHTS = [20, 18, 16, 14, 12, 10, 7, 3];

// Payouts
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
let balance = 1.0;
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

// Wallet & Contract State
let walletConnected = false;
let userAddress = null;
let provider = null;
let signer = null;
let contract = null;
let contractConnected = false;

// RSK Mainnet Config
const RSK_MAINNET = {
    chainId: '0x1e',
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
const winAmountEl = document.getElementById('win-amount');
const bonusOverlay = document.getElementById('bonus-overlay');
const freeSpinsCountEl = document.getElementById('free-spins-count');
const connectBtn = document.getElementById('connect-wallet');
const cashoutBtn = document.getElementById('cashout-btn');

const reels = [
    document.getElementById('reel1'),
    document.getElementById('reel2'),
    document.getElementById('reel3')
];

// Utility functions
function getRandomSymbol() {
    const total = SYMBOL_WEIGHTS.reduce((a, b) => a + b, 0);
    let rand = Math.random() * total;
    for (let i = 0; i < SYMBOLS.length; i++) {
        rand -= SYMBOL_WEIGHTS[i];
        if (rand <= 0) return SYMBOLS[i];
    }
    return SYMBOLS[0];
}

function formatBalance(val) {
    return val.toFixed(6);
}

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

function showWin(text, amount, type = 'win') {
    const winText = winDisplay.querySelector('.win-text');
    winText.textContent = text;
    winText.className = 'win-text ' + type;
    winAmountEl.textContent = `+${formatBalance(amount)} RBTC`;
    winDisplay.classList.remove('hidden');
    setTimeout(() => winDisplay.classList.add('hidden'), 2500);
}

function triggerBonus() {
    freeSpins = 10 + Math.floor(Math.random() * 5);
    freeSpinMultiplier = 3;
    currentMultiplier = freeSpinMultiplier;
    multiplierBox.classList.add('active');

    bonusOverlay.classList.remove('hidden');
    freeSpinsCountEl.textContent = `${freeSpins} FREE SPINS`;

    createParticles('🎁', 30);
    createParticles('⭐', 20);

    document.getElementById('bonus-feature').classList.add('active');
    setTimeout(() => bonusOverlay.classList.add('hidden'), 3000);
}

function checkWin(results) {
    const combo = results.join('');
    const wildSymbol = '⭐';

    if (PAYOUTS[combo]) return PAYOUTS[combo];

    const hasWild = results.includes(wildSymbol);
    if (hasWild) {
        const nonWilds = results.filter(s => s !== wildSymbol);
        if (nonWilds.length <= 1) {
            const targetSymbol = nonWilds[0] || '7️⃣';
            const fakeCombo = targetSymbol + targetSymbol + targetSymbol;
            if (PAYOUTS[fakeCombo]) {
                document.getElementById('wild-feature').classList.add('active');
                setTimeout(() => document.getElementById('wild-feature').classList.remove('active'), 2000);
                return { ...PAYOUTS[fakeCombo], wild: true };
            }
        } else if (nonWilds[0] === nonWilds[1]) {
            const targetSymbol = nonWilds[0];
            const fakeCombo = targetSymbol + targetSymbol + targetSymbol;
            if (PAYOUTS[fakeCombo]) {
                document.getElementById('wild-feature').classList.add('active');
                setTimeout(() => document.getElementById('wild-feature').classList.remove('active'), 2000);
                return { ...PAYOUTS[fakeCombo], wild: true };
            }
        }
    }

    if (results[0] === '🍒' && results[1] === '🍒') {
        return { mult: 2, type: 'small', name: 'Cherry Pair!' };
    }

    if (results[0] === results[1] || results[1] === results[2]) {
        return { mult: 1.5, type: 'small', name: 'Pair!' };
    }

    const diamondCount = results.filter(s => s === '💎').length;
    if (diamondCount >= 2) {
        document.getElementById('scatter-feature').classList.add('active');
        setTimeout(() => document.getElementById('scatter-feature').classList.remove('active'), 2000);
        return { mult: 3, type: 'scatter', name: 'Scatter Win!' };
    }

    return null;
}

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

// Main spin - uses contract if connected, otherwise simulation
async function spin() {
    if (isSpinning) return;

    const isFree = freeSpins > 0;

    if (!isFree && balance < bet) {
        messageEl.textContent = 'Not enough RBTC!';
        return;
    }

    isSpinning = true;
    spinBtn.disabled = true;
    messageEl.textContent = '';
    winDisplay.classList.add('hidden');

    let results;
    let contractPayout = 0;

    // Use smart contract if connected
    if (contractConnected && walletConnected) {
        try {
            messageEl.textContent = 'Sending transaction...';

            const betWei = ethers.utils.parseEther(bet.toString());
            const tx = await contract.spin({ value: betWei });

            messageEl.textContent = 'Waiting for confirmation...';
            const receipt = await tx.wait();

            // Parse Spin event
            const spinEvent = receipt.events?.find(e => e.event === 'Spin');
            if (spinEvent) {
                const [player, betAmt, resultArray, payout] = spinEvent.args;
                results = resultArray.map(r => SYMBOL_MAP[r] || '🍒');
                contractPayout = parseFloat(ethers.utils.formatEther(payout));
            } else {
                results = [getRandomSymbol(), getRandomSymbol(), getRandomSymbol()];
            }

            // Refresh balance
            const newBalance = await provider.getBalance(userAddress);
            balance = parseFloat(ethers.utils.formatEther(newBalance));

        } catch (err) {
            console.error('Contract spin failed:', err);
            messageEl.textContent = 'Transaction failed: ' + (err.reason || err.message);
            isSpinning = false;
            spinBtn.disabled = false;
            return;
        }
    } else {
        // Simulation mode
        if (!isFree) balance -= bet;
        else freeSpins--;

        const luckBoost = Math.random();
        if (luckBoost > 0.85) {
            const symbol = getRandomSymbol();
            results = Math.random() > 0.5
                ? [symbol, symbol, getRandomSymbol()]
                : [getRandomSymbol(), symbol, symbol];
        } else if (luckBoost > 0.97) {
            const symbol = getRandomSymbol();
            results = [symbol, symbol, symbol];
        } else {
            results = [getRandomSymbol(), getRandomSymbol(), getRandomSymbol()];
        }
    }

    updateDisplay();
    reels.forEach(r => r.classList.remove('win'));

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
            triggerBonus();
            messageEl.textContent = 'BONUS TRIGGERED!';
            messageEl.className = 'message bonus';
        } else if (win.type === 'jackpot') {
            const winAmt = contractConnected ? contractPayout : bet * win.mult * currentMultiplier;
            if (!contractConnected) balance += winAmt;
            totalWon += winAmt;
            showWin(win.name, winAmt, 'jackpot');
            createParticles('👑', 50);
            createParticles('💰', 30);
            document.getElementById('jackpot-feature').classList.add('active');
            setTimeout(() => document.getElementById('jackpot-feature').classList.remove('active'), 3000);
            messageEl.textContent = `JACKPOT! +${formatBalance(winAmt)} RBTC!`;
            messageEl.className = 'message win';
        } else {
            const winAmt = contractConnected ? contractPayout : bet * win.mult * currentMultiplier;
            if (!contractConnected) balance += winAmt;
            totalWon += winAmt;

            if (win.type === 'mega' || win.type === 'big') {
                showWin(win.name, winAmt, win.type);
                createParticles('⭐', 20);
            }

            messageEl.textContent = `${win.name} +${formatBalance(winAmt)} RBTC`;
            messageEl.className = 'message win';
        }

        bonusMeter = Math.min(100, bonusMeter + 10);
        if (bonusMeter >= 100) {
            bonusMeter = 0;
            triggerBonus();
        }
    } else {
        messageEl.textContent = 'Try again!';
        bonusMeter = Math.max(0, bonusMeter - 2);
    }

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

    if (autoSpinActive && balance >= bet) {
        autoSpinInterval = setTimeout(spin, 1000);
    }
}

// Flash Loan Spin - borrow, play, repay in one tx
async function flashLoanSpin() {
    if (!contractConnected || !walletConnected) {
        messageEl.textContent = 'Connect wallet & contract first!';
        return;
    }

    try {
        const houseBank = await contract.getHouseBank();
        const maxLoan = houseBank.div(2); // Borrow up to 50% of house bank

        const loanAmount = maxLoan;
        const betAmount = ethers.utils.parseEther(bet.toString());
        const numSpins = 5;

        messageEl.textContent = `Flash loan: borrowing ${ethers.utils.formatEther(loanAmount)} RBTC...`;

        const tx = await contract.flashLoanSpin(loanAmount, betAmount, numSpins);
        const receipt = await tx.wait();

        // Check events for results
        const flashEvent = receipt.events?.find(e => e.event === 'FlashLoan');
        if (flashEvent) {
            messageEl.textContent = `Flash loan success! Fee paid: ${ethers.utils.formatEther(flashEvent.args.fee)} RBTC`;
            messageEl.className = 'message win';
            createParticles('⚡', 30);
        }

        // Refresh balance
        const newBalance = await provider.getBalance(userAddress);
        balance = parseFloat(ethers.utils.formatEther(newBalance));
        updateDisplay();

    } catch (err) {
        console.error('Flash loan failed:', err);
        if (err.reason?.includes('Cannot repay')) {
            messageEl.textContent = 'Flash loan reverted - didn\'t win enough to repay!';
        } else {
            messageEl.textContent = 'Flash loan failed: ' + (err.reason || err.message);
        }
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
    if (autoSpinActive && !isSpinning) spin();
    else clearTimeout(autoSpinInterval);
});

spinBtn.addEventListener('click', spin);
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        spin();
    }
});

// Wallet Connection
async function connectWallet() {
    if (typeof window.ethereum === 'undefined') {
        alert('MetaMask not detected! Please install MetaMask.');
        window.open('https://metamask.io', '_blank');
        return;
    }

    try {
        const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
        userAddress = accounts[0];

        try {
            await window.ethereum.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: RSK_MAINNET.chainId }]
            });
        } catch (switchError) {
            if (switchError.code === 4902) {
                await window.ethereum.request({
                    method: 'wallet_addEthereumChain',
                    params: [RSK_MAINNET]
                });
            }
        }

        provider = new ethers.providers.Web3Provider(window.ethereum);
        signer = provider.getSigner();

        const rbtcBalance = await provider.getBalance(userAddress);
        balance = parseFloat(ethers.utils.formatEther(rbtcBalance));

        walletConnected = true;
        connectBtn.textContent = `${userAddress.slice(0, 6)}...${userAddress.slice(-4)}`;
        connectBtn.classList.add('connected');

        // Try to connect to contract
        if (CONTRACT_ADDRESS) {
            await connectContract();
        } else {
            // Prompt for contract address
            const addr = prompt('Enter FlashSlots contract address (or leave empty for simulation mode):');
            if (addr && ethers.utils.isAddress(addr)) {
                CONTRACT_ADDRESS = addr;
                localStorage.setItem('flashSlotsContract', addr);
                await connectContract();
            }
        }

        updateDisplay();
        messageEl.textContent = `Connected! Balance: ${formatBalance(balance)} RBTC`;
        messageEl.className = 'message win';

    } catch (err) {
        console.error('Wallet connection failed:', err);
        messageEl.textContent = 'Connection failed: ' + err.message;
    }
}

async function connectContract() {
    try {
        contract = new ethers.Contract(CONTRACT_ADDRESS, FLASH_SLOTS_ABI, signer);
        const houseBank = await contract.getHouseBank();
        contractConnected = true;

        const jackpot = parseFloat(ethers.utils.formatEther(houseBank)) * 0.5;
        document.getElementById('jackpot-amount').textContent = `${jackpot.toFixed(4)} RBTC`;

        messageEl.textContent = `Contract connected! House bank: ${ethers.utils.formatEther(houseBank)} RBTC`;
        messageEl.className = 'message win';
    } catch (err) {
        console.error('Contract connection failed:', err);
        contractConnected = false;
        messageEl.textContent = 'Contract not found. Running in simulation mode.';
    }
}

// Cash Out - send RBTC to user
async function cashOut() {
    if (!walletConnected) {
        messageEl.textContent = 'Connect wallet first!';
        return;
    }

    if (totalWon <= 0 && !contractConnected) {
        messageEl.textContent = 'Nothing to cash out! Win some RBTC first.';
        return;
    }

    if (contractConnected) {
        // Real cashout from contract winnings
        messageEl.textContent = 'Winnings are already in your wallet from contract!';
        messageEl.className = 'message win';
        createParticles('💰', 30);
        return;
    }

    // Simulation mode - show what would happen
    messageEl.textContent = `Simulation: Would send ${formatBalance(totalWon)} RBTC`;

    await new Promise(r => setTimeout(r, 1500));

    const txHash = '0x' + Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('');
    messageEl.innerHTML = `Simulated TX: <a href="https://explorer.rsk.co/tx/${txHash}" target="_blank" style="color: #00ffff;">${txHash.slice(0, 20)}...</a>`;
    messageEl.className = 'message win';

    createParticles('💰', 30);
    totalWon = 0;
}

connectBtn.addEventListener('click', connectWallet);
cashoutBtn.addEventListener('click', cashOut);

// Initialize
updateDisplay();
console.log('Flash Slots loaded!');
console.log('Simulation mode active. Connect MetaMask + deploy contract for real RBTC.');

if (CONTRACT_ADDRESS) {
    console.log('Contract address saved:', CONTRACT_ADDRESS);
}
