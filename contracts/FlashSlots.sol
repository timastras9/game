// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title FlashSlots
 * @notice Slot machine with flash loan functionality on RSK
 * @dev Players can borrow RBTC, play slots, and repay in one transaction
 */
contract FlashSlots is ReentrancyGuard, Ownable {

    // Slot symbols (represented as numbers 0-4)
    // 0: Cherry, 1: Lemon, 2: Clover, 3: Diamond, 4: Seven

    uint256 public constant FLASH_LOAN_FEE = 9; // 0.09% fee (9 basis points)
    uint256 public constant FEE_DENOMINATOR = 10000;

    uint256 public houseBank;
    uint256 public totalFlashLoans;
    uint256 public totalPayouts;

    // Payout multipliers (in basis points, 10000 = 1x)
    uint256 public constant JACKPOT_777 = 500000;    // 50x
    uint256 public constant DIAMONDS = 250000;        // 25x
    uint256 public constant CLOVERS = 100000;         // 10x
    uint256 public constant LEMONS = 50000;           // 5x
    uint256 public constant CHERRIES = 30000;         // 3x
    uint256 public constant TWO_CHERRIES = 20000;     // 2x

    event Spin(address indexed player, uint256 bet, uint8[3] result, uint256 payout);
    event FlashLoan(address indexed borrower, uint256 amount, uint256 fee);
    event Deposit(address indexed depositor, uint256 amount);
    event Withdrawal(address indexed owner, uint256 amount);

    constructor() Ownable(msg.sender) {}

    /**
     * @notice Deposit RBTC into the house bank
     */
    function deposit() external payable {
        require(msg.value > 0, "Must deposit something");
        houseBank += msg.value;
        emit Deposit(msg.sender, msg.value);
    }

    /**
     * @notice Owner withdraws from house bank
     */
    function withdraw(uint256 amount) external onlyOwner {
        require(amount <= houseBank, "Insufficient house bank");
        houseBank -= amount;
        payable(owner()).transfer(amount);
        emit Withdrawal(msg.sender, amount);
    }

    /**
     * @notice Execute a flash loan to play slots
     * @param loanAmount Amount of RBTC to borrow
     * @param betAmount Amount to bet per spin
     * @param numSpins Number of spins to play
     */
    function flashLoanSpin(
        uint256 loanAmount,
        uint256 betAmount,
        uint256 numSpins
    ) external nonReentrant {
        require(loanAmount <= houseBank, "Loan exceeds house bank");
        require(betAmount > 0, "Bet must be positive");
        require(numSpins > 0 && numSpins <= 10, "1-10 spins allowed");
        require(betAmount * numSpins <= loanAmount, "Bet exceeds loan");

        uint256 fee = (loanAmount * FLASH_LOAN_FEE) / FEE_DENOMINATOR;
        uint256 repaymentRequired = loanAmount + fee;

        // Track the loan
        totalFlashLoans += loanAmount;

        // Player starts with loaned amount
        uint256 playerBalance = loanAmount;

        // Execute spins
        for (uint256 i = 0; i < numSpins; i++) {
            if (playerBalance < betAmount) break;

            playerBalance -= betAmount;

            // Generate pseudo-random result (using blockhash + player + nonce)
            uint8[3] memory result = _spin(i);

            // Calculate payout
            uint256 payout = _calculatePayout(result, betAmount);

            if (payout > 0) {
                require(payout <= houseBank, "Payout exceeds house bank");
                playerBalance += payout;
                houseBank -= (payout - betAmount); // House pays net winnings
                totalPayouts += payout;
            } else {
                houseBank += betAmount; // House keeps losing bet
            }

            emit Spin(msg.sender, betAmount, result, payout);
        }

        // Flash loan repayment check
        require(playerBalance >= repaymentRequired, "Cannot repay flash loan - transaction reverts");

        // Repay loan + fee
        houseBank += fee; // Fee goes to house

        // Send profit to player
        uint256 profit = playerBalance - repaymentRequired;
        if (profit > 0) {
            payable(msg.sender).transfer(profit);
        }

        emit FlashLoan(msg.sender, loanAmount, fee);
    }

    /**
     * @notice Regular spin (no flash loan)
     */
    function spin() external payable nonReentrant {
        require(msg.value > 0, "Must bet something");
        require(msg.value <= houseBank / 10, "Bet too large"); // Max 10% of house bank

        uint8[3] memory result = _spin(0);
        uint256 payout = _calculatePayout(result, msg.value);

        if (payout > 0) {
            require(payout <= houseBank + msg.value, "Payout exceeds bank");
            houseBank -= (payout - msg.value);
            totalPayouts += payout;
            payable(msg.sender).transfer(payout);
        } else {
            houseBank += msg.value;
        }

        emit Spin(msg.sender, msg.value, result, payout);
    }

    /**
     * @dev Generate spin result
     */
    function _spin(uint256 nonce) internal view returns (uint8[3] memory) {
        uint8[3] memory result;

        for (uint256 i = 0; i < 3; i++) {
            uint256 rand = uint256(keccak256(abi.encodePacked(
                blockhash(block.number - 1),
                msg.sender,
                nonce,
                i,
                block.timestamp
            )));

            // Weighted random: Cherry(30%), Lemon(25%), Clover(20%), Diamond(15%), Seven(10%)
            uint256 roll = rand % 100;
            if (roll < 30) result[i] = 0;      // Cherry
            else if (roll < 55) result[i] = 1; // Lemon
            else if (roll < 75) result[i] = 2; // Clover
            else if (roll < 90) result[i] = 3; // Diamond
            else result[i] = 4;                 // Seven
        }

        return result;
    }

    /**
     * @dev Calculate payout based on spin result
     */
    function _calculatePayout(uint8[3] memory result, uint256 bet) internal pure returns (uint256) {
        // Check for 3 of a kind
        if (result[0] == result[1] && result[1] == result[2]) {
            if (result[0] == 4) return (bet * JACKPOT_777) / 10000;  // 777
            if (result[0] == 3) return (bet * DIAMONDS) / 10000;     // Diamonds
            if (result[0] == 2) return (bet * CLOVERS) / 10000;      // Clovers
            if (result[0] == 1) return (bet * LEMONS) / 10000;       // Lemons
            if (result[0] == 0) return (bet * CHERRIES) / 10000;     // Cherries
        }

        // Check for 2 cherries at start
        if (result[0] == 0 && result[1] == 0) {
            return (bet * TWO_CHERRIES) / 10000;
        }

        return 0;
    }

    /**
     * @notice Get current house bank balance
     */
    function getHouseBank() external view returns (uint256) {
        return houseBank;
    }

    /**
     * @notice Receive RBTC directly (adds to house bank)
     */
    receive() external payable {
        houseBank += msg.value;
        emit Deposit(msg.sender, msg.value);
    }
}
