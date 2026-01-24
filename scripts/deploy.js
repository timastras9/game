const hre = require("hardhat");

async function main() {
  console.log("Deploying FlashSlots to RSK...");

  const FlashSlots = await hre.ethers.getContractFactory("FlashSlots");
  const flashSlots = await FlashSlots.deploy();

  await flashSlots.waitForDeployment();
  const address = await flashSlots.getAddress();

  console.log(`FlashSlots deployed to: ${address}`);
  console.log("\nNext steps:");
  console.log(`1. Fund the house bank: send RBTC to ${address}`);
  console.log("2. Update frontend with contract address");
  console.log("3. Players can now flash loan spin!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
