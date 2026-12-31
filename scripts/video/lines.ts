// Every sentence of the film. The first number is the part it belongs to.
export const lines = {
  "1.1": "You order a phone, and a brick arrives.",
  "1.2": "Who swapped it? The seller? The warehouse? The courier? Or the buyer?",
  "1.3": "Today the marketplace decides. But it also runs the warehouse, holds the money and keeps the records.",
  "1.4": "So when its own warehouse loses a parcel, it judges itself.",
  "1.5": "Baton gives that job to a smart contract that nobody controls.",

  "2.1": "First we need a box that can sign for itself. This is our seal: a pinch of mustard seeds under clear tape. Nobody can lay them the same way twice.",
  "2.2": "The phone turns the way they fell into a signing key. There is no chip in it, and it costs almost nothing.",
  "2.3": "What about a photo of the seal? Real seeds stand up from the paper. A photo is flat, so the phone refuses it.",
  "2.4": "And if somebody opens the box, some of the seeds roll. The phone shows which ones.",

  "3.1": "There is only one rule. You are responsible for a parcel until the next person signs for it.",
  "3.2": "At every handover, the seal signs, the person who takes the box signs, and the person who gives it signs.",

  "4.1": "This is the buyer's door. On the left is the courier's phone, in Telugu. On the right is the buyer's phone.",
  "4.2": "The buyer scans the seal first. Then the box is opened, while both of them are watching.",
  "4.3": "The buyer pays in cash, and signs with a fingerprint. No wallet, no gas, and no crypto to buy.",
  "4.4": "The courier keeps the notes. In the same transaction, the contract takes ₹20,000 from the courier's bond, and the seller is paid.",

  "5.1": "Now let us catch a thief. This courier will swap the phone on the way.",
  "5.2": "The buyer pays ₹20,000 into the contract. The warehouse and the courier each lock the same amount of their own money.",
  "5.3": "The warehouse signs for the box, and then the courier signs. These receipts stay off the chain, so they cost nothing.",
  "5.4": "Then the courier opens the box and puts in a brick. Some seeds roll, and the buyer's phone sees it. The buyer does not sign.",
  "5.5": "The delivery date passes, and the contract asks who has the box. The seller shows a receipt. The warehouse shows a receipt. The courier has none.",
  "5.6": "Can the courier escape? Forge the buyer's signature: refused. Take the bond and run: refused.",
  "5.7": "Time is up. The buyer is refunded, and the seller is paid from the courier's bond. No support team decided this.",

  "6.1": "This is the architecture. People sign receipts for each other on their phones, so a normal handover needs no transaction.",
  "6.2": "Our relay pays the gas, so nobody needs a wallet.",
  "6.3": "The contract is written in Solidity. It holds the money, checks every receipt and decides who pays.",
  "6.4": "This is its heart. The seal signs that it was there. The giver and the receiver sign what they saw. If one of the three is missing, the receipt is worth nothing.",
  "6.5": "What if our server disappears? Then any wallet can send the same receipts.",
  "6.6": "What if we want to change a result? We cannot. The contract has no owner, no pause button and no upgrade.",
  "6.7": "An honest order takes three transactions. On Base that is about 30 paise.",
  "6.8": "A computer played against this contract, like a chess program. One person is honest, and everybody else works together against them.",
  "6.9": "It tried 4.4 million moves. The honest person never lost the item or its price.",
  "6.10": "It also found a real hole in our own design. We closed it, and you can play it on the site.",

  "7.1": "Baton cannot look inside a box. If you open it alone, three reviewers have to decide. And somebody has to lock real money. We say that openly.",
  "7.2": "But the company that loses your parcel does not get to judge it any more. That is Baton.",
} as const;

export type Line = keyof typeof lines;
