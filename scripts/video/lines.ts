// Every sentence of the film. The first number is the part it belongs to.
export const lines = {
  "1.1": "You order a phone, and a brick arrives.",
  "1.2": "Who swapped it? The seller? The warehouse? The courier? Or the buyer?",
  "1.3": "In 2025, one helpline in India got 425 complaints like this every day.",
  "1.4": "Today the marketplace decides. But it also runs the warehouse, holds the money and keeps the records.",
  "1.5": "So when its own warehouse loses a parcel, it judges itself.",
  "1.6": "Baton gives that job to a smart contract that nobody controls.",

  "2.1": "The box has to sign for itself. This is our seal: a pinch of mustard seeds under clear tape. Nobody can lay them the same way twice.",
  "2.2": "The phone turns the way they fell into a signing key. There is no chip in it, and it costs almost nothing.",
  "2.3": "What about a photo of the seal? Real seeds stand up from the paper. A photo is flat, so the phone refuses it.",
  "2.4": "And if somebody opens the box, some of the seeds roll. The phone shows which ones.",

  "3.1": "There is only one rule. You are responsible for a parcel until the next person signs for it.",
  "3.2": "At every handover, the seal signs, the person who takes the box signs, and the person who gives it signs.",

  "4.1": "This is the buyer's door. On the left, the courier's phone, in Telugu. On the right, the buyer's.",
  "4.2": "The buyer scans the seal first. Then the box is opened, while both of them are watching.",
  "4.3": "The buyer pays in cash, and signs with a fingerprint. No wallet, no gas, and no crypto to buy.",
  "4.4": "The courier keeps the notes. In the same transaction, ₹20,000 leaves the courier's bond, and a funder pays the seller early, for 2 percent.",

  "5.1": "Now let us catch a thief. This courier will swap the phone on the way.",
  "5.2": "The buyer pays ₹20,000 into the contract. The warehouse and the courier each lock the same amount of their own money.",
  "5.3": "The warehouse signs for the box, and then the courier signs for it.",
  "5.4": "Then the courier opens the box and puts in a brick. Some seeds roll, and the buyer's phone sees it. The buyer does not sign.",
  "5.5": "The delivery date passes, and the contract asks who has the box. The seller and the warehouse show a receipt. The courier has none.",
  "5.6": "Can the courier escape? Forge the buyer's signature: refused. Take the bond and run: refused.",
  "5.7": "Time is up. The buyer is refunded, and the seller is paid from the courier's bond. No support team decided this.",

  "6.1": "Returns work the same way, backwards. The courier checks the phone at the door, seals the box again and signs.",
  "6.2": "That signature refunds the buyer at once. Nobody waits for a warehouse to agree.",
  "6.3": "Then the warehouse signs for the return, and loses it. The contract asks for the next receipt, and the warehouse has none.",
  "6.4": "So the warehouse pays the seller. This time it does not judge itself.",

  "7.1": "A warehouse has no time for phones. So a camera over the belt reads every seal while the box moves past.",
  "7.2": "Each box signs for itself, and then the scanners of both companies sign. These receipts stay off the chain, so they cost nothing.",
  "7.3": "Box 3 has been opened. Its seeds have moved, so the courier's scanner does not sign, and the warehouse still answers for it.",
  "7.4": "A stolen scanner is stopped with one signature. And when two parcels get lost, whoever signed last pays.",

  "8.1": "This is the architecture. People sign receipts on their phones, so a normal handover needs no transaction.",
  "8.2": "The contract is written in Solidity. It holds the money, checks every receipt and decides who pays.",
  "8.3": "This is its heart. The seal, the giver and the receiver have to sign. Without one of them, the receipt is worth nothing.",
  "8.4": "Our relay pays the gas. If it disappears, any wallet can send the same receipts.",
  "8.5": "What if we want to change a result? We cannot. The contract has no owner, no pause button and no upgrade.",
  "8.6": "An honest order takes three transactions. On Base that is about 30 paise.",
  "8.7": "A computer tried 4.4 million moves against one honest person, who never lost the item or its price.",
  // Only said when the film is made on a public network.
  "8.8": "All of this runs on a public test network, and anybody can open a case and check each transaction.",

  "9.1": "Baton cannot look inside a box. If you open it alone, three reviewers have to decide. And somebody has to lock real money.",
  "9.2": "But the company that loses your parcel does not get to judge it any more. That is Baton.",
} as const;

export type Line = keyof typeof lines;
