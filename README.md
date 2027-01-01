# Baton

![Baton's front page asks: Who swapped the phone? Next to it is an open parcel with a brick in it, and a torn seal.](docs/images/home.jpg)

**When a parcel goes wrong, the company that runs the warehouse usually decides who pays. Baton gives that job to a smart contract.**

One rule settles every case:

> You are responsible for a parcel until you show that the next person signed for it in good condition.

Each time the box changes hands, three signatures make a receipt: the seal on the box, the person taking it and the person giving it. The receipts stay on people's phones. They reach the blockchain only when money has to move. Whoever cannot show the next receipt pays, from money they locked before the parcel left the shop.

Built for the Blockchain Hackathon at Elan, IIT Hyderabad. Theme: Trust in Centralized E-Commerce Fulfillment Networks. **Track 3, Returns and Disputes.**

[![Tests](https://github.com/sanjeevkurma867-maker/baton/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/sanjeevkurma867-maker/baton/actions/workflows/test.yml) GitHub runs the tests again after each change.

**It is designed for a real door in India:**

- **The seal is a pinch of mustard seeds** under clear tape. Phones turn the way they fell into a signing key, and see when somebody has been inside.
- **Cash on delivery works.** The courier keeps the notes, and in the same transaction the same amount leaves the courier's bond. So nobody can run away with the seller's money.
- **It works with no internet and no wallet,** with a fingerprint, in Telugu, Hindi and English, read aloud.
- **A courier with no money can start,** because people who trust them can stand behind them, for rent.
- **A computer has played 4.4 million moves against one honest person.** That person never lost the item or its price.

## Try it

| Open | What you can do |
|---|---|
| **Play** | Choose who cheats in one of thirteen stories: the seller, the warehouse, the courier, the buyer, or two of them together. Each one sends real transactions, and then lets you try to escape as the cheat |
| **Use real phones** | Put a box on the table and hand it over with your own phones, in English, Telugu or Hindi, with or without internet |
| **The seal** | Try to fool the seal with a photo, a knife or a new one |
| **Carriers** | See every carrier's record, or put money behind one |

You need no wallet, no account and no test money.

![A story on Baton's page. The courier has opened the box, and the buyer's phone shows which seeds of the seal have moved. The buyer does not sign.](docs/images/play.jpg)

| The seal is checked, in Telugu | No internet: phones read each other's codes | Anyone can look up a courier |
|:---:|:---:|:---:|
| <img src="docs/images/seal.jpg" width="230" alt="A phone in Telugu. The camera sees the seal, and every seed has a yellow mark because it is where it should be."> | <img src="docs/images/codes.jpg" width="230" alt="A phone in Telugu with no internet. It shows its signature as a moving code for the other phone to read."> | <img src="docs/images/carrier.jpg" width="400" alt="A courier's public record: 22,500 rupees behind them, 2,500 of it their own, one parcel delivered, never found responsible."> |

<!-- contracts:start -->
The contracts are live on **Base Sepolia** (chain 84532).

| Contract | What it does | Address | Deployed in |
|---|---|---|---|
| **Baton** | Holds the money and decides who pays | [`0x175913daa86826e394a2a4973ca266ed49f439a2`](https://sepolia.basescan.org/address/0x175913daa86826e394a2a4973ca266ed49f439a2#code) | [0x0e738d57…](https://sepolia.basescan.org/tx/0x0e738d579d8e498d7af68d519a0d416f3be53ade14a76d81a360c74f424475e4) |
| **TestRupee** | Play money that anyone can make | [`0xa72b82f54b4a98c37b74e6b1f8fd0cc5545f8773`](https://sepolia.basescan.org/address/0xa72b82f54b4a98c37b74e6b1f8fd0cc5545f8773#code) | [0x13f515a1…](https://sepolia.basescan.org/tx/0x13f515a19b393489e5f0005e12eff07748cdb8109108d74c38dc143f0c1459f2) |
| **Batch** | Sends several signed actions as one transaction | [`0x05c5c7463cd99d21414bf6d040e8d94ec4e1b2d3`](https://sepolia.basescan.org/address/0x05c5c7463cd99d21414bf6d040e8d94ec4e1b2d3#code) | [0x034044d0…](https://sepolia.basescan.org/tx/0x034044d0b264eaf4080347f45ac90526f13365193177631515ebc03014bdad7a) |
| **Passkeys** | Makes wallets that open with a fingerprint | [`0x9ae9e309b2a8dac4fb09ce73e9b0c1cb13715b83`](https://sepolia.basescan.org/address/0x9ae9e309b2a8dac4fb09ce73e9b0c1cb13715b83#code) | [0x343c7786…](https://sepolia.basescan.org/tx/0x343c7786f09fda58085384cebcb5329573144508e5b8f02aed5603ebef62358c) |
| **Pools** | Lets people stand behind a carrier with their money | [`0x138ca4afb6449ab804ef06289f8d33d6086a01d1`](https://sepolia.basescan.org/address/0x138ca4afb6449ab804ef06289f8d33d6086a01d1#code) | [0x4e51872d…](https://sepolia.basescan.org/tx/0x4e51872da001171d4431d760a9eb1d95840aa74a1d5aac05bf725f802349d62a) |
<!-- contracts:end -->

### Played on the public network

<!-- live:start -->
**All thirteen stories have been played on Base Sepolia**, on 1 January 2027, in a real browser, with real clicks, and all of them at the same time.
Then the pages of four phones took one order to the door and back. The computer pressed their buttons and pretended their fingerprints, and everything after that was real:
55 transactions, and together they cost 0.000073 test ETH. `npm run live` plays them again.

<details><summary><b>Open any of the transactions</b></summary>

| Who cheats | How it ended | Transactions |
|---|---|---|
| Everyone is honest | The return window ends quietly | [1](https://sepolia.basescan.org/tx/0xb06300b37ac89cb3af91fa539c22dac1b936574dcda8a08d0f5c7d3b5603e6e8) [2](https://sepolia.basescan.org/tx/0xb128e052b6a00655fee385f0daed1952d888ca31bd6358daa65412ad29fbe523) [3](https://sepolia.basescan.org/tx/0x71687a034d26b14602b1b7b6b0c64d0a941464d15f61ee791840eec9d4b51103) |
| Nobody knows the courier | The seller still gets ₹20,000 | [1](https://sepolia.basescan.org/tx/0x646b2106cb484e106b3331476ba6437586e783e284f84c3de07d52495a6765d7) [2](https://sepolia.basescan.org/tx/0x5d681bf746b84006158bbb392a3b19e6febc7513f9c56c45872d5565682d1d28) [3](https://sepolia.basescan.org/tx/0xa199985a5d5004382e9c24afbd8b7814ac15d2fb0a414daadbd86348931626fb) [4](https://sepolia.basescan.org/tx/0x6158b70e7b37746d439a0c4db25fc6fe2553bb831528442efa71cbf8eb583b6f) |
| The courier and the buyer lie together | Two of three reviewers name the courier | [1](https://sepolia.basescan.org/tx/0xb3490b89ef1bbd79bb78c743fd01cbf03942edd7818c17289f0315989aa3c9b5) [2](https://sepolia.basescan.org/tx/0x91cf80cc2a66d9a0488606e30d520aa90f23d546f713c6497ad6b47e61d4b8ed) [3](https://sepolia.basescan.org/tx/0x81394e9054f67edd19da68ee5f66bed7399353e45332308a4b6987825a3592cf) [4](https://sepolia.basescan.org/tx/0x766c3f96143a05f6759c33f41bea8ef0dcdbbae4c36d5a850b23cc89026c0b59) |
| The seller ships a brick | The buyer gets ₹20,000 back | [1](https://sepolia.basescan.org/tx/0xbdc882826905f35424dfbfa5f83d28d6dc88c862755aa4072548711cdd21e8b5) [2](https://sepolia.basescan.org/tx/0x1fae7aaf1bf0d8fb7ad434c1c4e7d08fad343f0f5b3ef7b957e9a99711e0791e) [3](https://sepolia.basescan.org/tx/0xecd061e9566e3b1a15e4a3f4ae8bd112a755ef65e4b26a033013c64a9654cf89) |
| The seller ships a brick, and nobody sees it opened | Two of three reviewers name the seller | [1](https://sepolia.basescan.org/tx/0x4ad146b09948aa2ee305b9a114f9c3d6813d284f6cd423f3076f700f1df8dec4) [2](https://sepolia.basescan.org/tx/0x24a63d7f06d7b867c1ae29784ea63792fe67de6e45e40a5ced6717e7b4f65f17) [3](https://sepolia.basescan.org/tx/0x073924a49244e7ff6c287e36273f8184280d50b7388cfee7c632f242c81dbbe8) [4](https://sepolia.basescan.org/tx/0x2a55c8d80d012af2270a02d5906e8e15cc77794e6acb612e75a74bca0e6a6444) |
| The warehouse sends a look-alike from another shelf | The warehouse pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0xc648c39e8210ac6ef8e2d4e226c83021840456e03165123c60069848987a974c) [2](https://sepolia.basescan.org/tx/0xf01eebb40887b11e37100bceb80adf0981e9a5135708acd037aaad1d9afb17cc) [3](https://sepolia.basescan.org/tx/0xca893a8bc1607fbc8154b5d6a0ee485b1cea92949fcfd45ddc7b19d0055cfe6e) |
| The warehouse prints a copy of the seal | The warehouse pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x11145d384c080739221080bd3e2280cbcc1ec3ed389c8b249fe3cea976ebaa35) [2](https://sepolia.basescan.org/tx/0xce100d87ca32602527680fa81119bb5b96a6f9394739f83f63c77f2798aa3e51) [3](https://sepolia.basescan.org/tx/0x39675398430ad720ab2ac3d37db9ab34744cfcfeef08545e10befa483a7c5209) |
| The warehouse loses a return | The warehouse pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x4e70b84e435c74ca3ae00ba81aa272e535f6d61dbb792b11f669de8193e31052) [2](https://sepolia.basescan.org/tx/0x6e124703aa7c95135bea416b231a4d6fd42f3a017d7406147c54b0caf691d5e1) [3](https://sepolia.basescan.org/tx/0xd4445dd05d5a439152826f9bcc27dea1ef4c372efe061175d81e6972a0df63f9) [4](https://sepolia.basescan.org/tx/0xda75b5185e24775891c1355d26565cdfea6505a8a25c3b8c8c766468861f6595) [5](https://sepolia.basescan.org/tx/0x8713978fd6d95678c35e0ac54a2e7995199e1fa50772aed144d81f08eb5719c7) |
| The courier swaps the phone on the way | The courier pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x218371f66d0426ab5f03706faaaeaa3017904372e2a72e2669979444840cb7b1) [2](https://sepolia.basescan.org/tx/0x86e95c7e0fe2c72749f304cdf2a51a9c2a4cf160dde16f3695d9088ba7f7edcb) [3](https://sepolia.basescan.org/tx/0xfc9252a0be89d96ecd86e126ddc2d8ec20fee279454fbaac3bdf2f2f99528710) |
| The courier keeps the buyer's cash | The courier keeps the cash, and that is fine | [1](https://sepolia.basescan.org/tx/0x8732d725983467bc766448861312aadc4694a194ca397c057106f8111d697e44) [2](https://sepolia.basescan.org/tx/0x24d6c6da18fded94aa0a8bf98524c584da28bac9efbd0e6d2c934a948fb6fd45) [3](https://sepolia.basescan.org/tx/0xf738d2e3e1da7671ac8bbb9d1267d6c6f89c32ad298cdb21b49fbac8ae75ce31) |
| The courier signs for a return without looking | The courier pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x03760ec3f1d94313626d819287a4ed5199ea711f07b01f8474576e5675ee1725) [2](https://sepolia.basescan.org/tx/0x5d3a6ad32b234bcb90a293c97b553e29ac552ccf4bb89b9990c77c59aeada686) [3](https://sepolia.basescan.org/tx/0x4d015877a9a14b2b80c8c11efbb7b9512594dc91869fbb79359dd6d131635685) [4](https://sepolia.basescan.org/tx/0x9efa2425b1dfbe96005e2691a1c013d47a40dd8b28814060b2c3407985155125) [5](https://sepolia.basescan.org/tx/0x0dea9a2e1999bab89710225d11b6d91b9f173f9dc18a9c9d987d8f5108e66060) |
| The buyer returns a brick | The seller keeps the money | [1](https://sepolia.basescan.org/tx/0xc213e18403d7a3211c48f80a0606b2aa49fa61ddb873fa70c1efcead95c17447) [2](https://sepolia.basescan.org/tx/0x1968a811da4ffbe8abec9489a406600c1942ac28555822b40071d2002ca3f9e3) [3](https://sepolia.basescan.org/tx/0x86fea5eafab69a2398004216a532cdf21e173b25ffea968ae5e5cb60ea6b942d) |
| The buyer says it never came | The seller is paid ₹20,000 | [1](https://sepolia.basescan.org/tx/0x4ebca55854a02437f7242d142a9fbe0cf919e7b143cadef2c07a256aa0496698) [2](https://sepolia.basescan.org/tx/0x15a3c01d6c21ebaf70e0f00f164b5e39382f6bc9944e397d96289b2988d5e9bd) [3](https://sepolia.basescan.org/tx/0x4d2b50a3e81ab49959879ccb6ea86e998e305ab20af2f3cfe384312df57b6a03) [4](https://sepolia.basescan.org/tx/0x98bdc4db56eefc715b82ac54c5a54e11e2c15b5d938a26493a798447cc5b1c4e) |
| Cash at the door, and the buyer sends it back | The item went back to the seller | [1](https://sepolia.basescan.org/tx/0x6340f6a04663a4b92effcaf1ec358769b6ad62c2d5d281cdf0339f73427c5f71) [2](https://sepolia.basescan.org/tx/0x83a4e6b76fcefe923140222d0d44eef4ff03f232962c0b67e0b160ed0a0400fc) [3](https://sepolia.basescan.org/tx/0xa7807640181a5617d8967265d9696e79e2a5506636d7603fed31cd9056b3dbf0) [4](https://sepolia.basescan.org/tx/0xf3e8c8eabfc75575b5e856e25bfb084756d29b49144227925625ef45929f268a) [5](https://sepolia.basescan.org/tx/0xe9ecd23bcd56a1f7b6fec656263ab108d3409ba4672a1e9c91700367d324443e) [6](https://sepolia.basescan.org/tx/0x7eca07d5ab112cc9f2a852940c076963f1578e816458b7e4b28a49ba950ab901) [7](https://sepolia.basescan.org/tx/0xa1ec6a99b8c23a41018fab9cdb2fb151a670f2fba360c69a21a735e4a4fdc134) [8](https://sepolia.basescan.org/tx/0x74070a2a522dd372a261943b2b8eaab41eb9288d3637954f11de585615828375) |

</details>
<!-- live:end -->

## Short answers first

| The question | In one sentence | More |
|---|---|---|
| Who does not trust whom? | The seller, the warehouse, the courier, the buyer, and whoever pays the seller early. When a parcel goes wrong, each of them is better off if another one is blamed | [Why a blockchain](#why-this-needs-a-blockchain) |
| Why can none of them keep the database? | Whoever keeps it also keeps the money and the clock, and would judge their own case | [Why a blockchain](#why-this-needs-a-blockchain) |
| Would a normal database do just as well? | For the receipts, yes, and most of them never touch the chain. For the money, the clock, the bonds and the deal, no | [Why a blockchain](#why-this-needs-a-blockchain) |
| Does it work, with contracts that are online? | Yes. Every story has been played on the public test network, and every transaction is linked | [The proof](#played-on-the-public-network) |
| How is a cardboard box tied to its record? | By a pinch of seeds across its opening. A phone turns the way they fell into a key, and the address of that key is part of the deal | [The seal](#how-the-box-is-tied-to-its-record) |
| Who vouches for the item, and what if they lie? | The person who takes the box. Once they have signed, they answer for it, so signing for a bad one costs them the full price | [The seal](#how-the-box-is-tied-to-its-record) |
| Would it fit into a real warehouse? | Parcels are scanned there already, and the same scan signs. At the door it takes cash, and works without internet and without a wallet | [A real door](#it-has-to-work-at-a-real-door) |
| How safe is it, and what can it not do? | A computer played 4.4 million moves against one honest person, who never lost the item or its price. The limits are written down too | [How we know](#how-we-know-that-it-works), [limits](#what-baton-cannot-do), [security](docs/SECURITY.md) |
| Who can see what, and what does it cost? | Names, addresses, the product and the photos never reach the chain. An honest order costs about 30 paise | [Privacy](#what-stays-private), [costs](#what-it-costs) |
| What is new, and which Web3 tools does it use? | The box signs for itself, responsibility travels with it, and the courier's bond pays for the cash at the door | [What is new](#what-is-new) |
| How do the parts fit together? | Phones sign, a relay pays the gas, and the contract decides | [Architecture](docs/ARCHITECTURE.md), or [everything as a PDF](docs/Baton.pdf) |

## The problem

A seller sends stock to someone else's warehouse. From then on, other people hold the goods, and one company runs the warehouse, keeps the records, holds the money and judges the claim.

- Meesho describes it on its own blog: a seller ships a bedsheet and [a bar of soap comes back](https://www.meesho.io/blog/when-the-wrong-thing-comes-back-how-meesho-stopped-putting-the-burden-on-sellers). The seller had to film the unboxing and claim within 7 days, and the money was stuck for about 15 days.
- The time to claim is short everywhere: [7 days on Meesho, 14 on Flipkart, 15 on Amazon](https://www.clickpost.ai/blog/return-fraud-statistics-india). One seller in Surat says claims are [refused even with full proof](https://www.thecore.in/business/from-turtles-to-plants-fake-returns-impacting-businesses-online-3752301).
- A police complaint in Ahmedabad, [reported in November 2026](https://deshgujarat.com/2026/11/23/mobile-phone-parcels-stolen-swapped-with-cardboard-rolls-delivery-boy-booked-in-ahmedabad/), says a delivery worker replaced four phones worth ₹3.9 lakh with other things and handed the boxes back as undelivered.
- Buyers have the same problem from the other side. In 2022 [a laptop order arrived as soap](https://www.businesstoday.in/technology/story/student-orders-laptop-from-flipkart-but-gets-soap-delivered-company-responds-348399-2022-09-28). The delivery code had been given before the box was opened, and Flipkart agreed to a refund after the buyer posted about it online.

Platforms are working on this. Meesho now photographs returns at every step, and its own system works out which company in the chain is responsible. That can work well. But the seller, the courier and the buyer all have to take the platform's word for it, and when the platform's own warehouse loses the parcel, it judges itself.

**The untapped opportunity:** we did not find a service that settles these cases without one of the parties controlling it.

## How it works

| Step | What happens | On the blockchain? |
|---|---|---|
| Agree | The seller, the warehouse and the courier sign the same terms: price, weight, route, deadlines, the seal and three reviewers | No |
| Pay | The buyer's one signature accepts those exact terms and pays, or promises cash at the door. The full price is locked in each carrier's bond | Yes |
| Hand over | The seal signs that it was there. Then the receiver and the giver sign what they saw | No |
| Deliver | The buyer signs. If a funder has offered, the seller is paid at that moment | Yes |
| Return | The courier opens the box, checks the item, closes it with a new seal and signs. The buyer is refunded at the door | Yes |
| Dispute | The contract asks who has the parcel. Each holder shows the receipt that passes it on. Whoever has none pays | Yes |

If you know payment channels, this is one for responsibility. People sign updates between themselves, and the chain only ever needs to see the last one.

![The parts of Baton. Seller, warehouse, courier and buyer give each other signed receipts. A relay, or any wallet, sends receipts to the contracts, and every phone reads the contracts itself. On the blockchain are Baton, which holds the money and decides who pays, Pools, Passkeys and a test rupee.](docs/images/parts.jpg)

On the page **How it works** you can switch off each part of this picture and see what still works. [Architecture](docs/ARCHITECTURE.md) has the details.

### Who pays when something goes wrong

| What happened | What the receipts show | Who pays |
|---|---|---|
| The box never arrives | The last signature shows who had it | That carrier, from its bond |
| Someone opens it on the way | The next phone sees that the seeds have moved, so nobody signs for the box | Whoever has it |
| The seal is whole but the item is wrong | The buyer and the courier both sign for what they saw | The seller, who closed the box |
| The buyer says it never came | The buyer's own signature | Nobody. The seller keeps the money |
| The courier keeps the buyer's cash | The courier signed for the notes | The courier. The same amount left its bond at that moment |
| The buyer returns a brick | The courier looks first and does not sign | The buyer, who gets no refund |
| A good return is swapped on the way | The courier signed for the right item | The courier |
| Nobody takes the box | It goes back the way it came, signed for at every step | Nobody. The seller gets the item and the buyer gets the money |
| The buyer opened it alone and says it is wrong | Nothing, because only one person saw it | Three reviewers decide |
| A courier and a buyer swear that a good phone was a brick | Both signatures, so the reviewers have to look | Whoever they name, and that can be the courier |

### Two trade-offs that cannot be designed away

**Paying the seller at once, while the buyer can still return the item.** The same money cannot do both. So the buyer's payment stays in the contract until the return window ends, and somebody else, a funder, pays the seller at delivery for a small discount, 2% in the demo. If the item comes back, the contract refunds the buyer, and the seller's bond repays the funder. If that bond is too small, the funder loses the rest. That is the risk the 2% pays for.

**Somebody has to be the judge in the end.** Three reviewers are, but only when no signature can settle a case, for example when a buyer opened the box with nobody watching. Everyone accepts the same three before any money moves. Two must agree, and those two share a fee. Every other case follows a rule that everyone signed in advance.

## Why this needs a blockchain

**Who does not trust whom?** The seller fears that the warehouse loses a return and then rules on its own claim. The warehouse and the courier fear being charged for a swap that somebody else made. The buyer fears a brick, and the seller fears a buyer who says there was one. A funder who pays the seller early fears all of them.

**Would a normal database do just as well?** For storing the receipts, yes. A signature is hard to forge wherever it is kept, and Baton does not even put most receipts on the chain. But four things would depend on whoever runs it:

1. **The money.** Whoever holds it is the judge, whatever the records say. The contract has no owner, no pause button and no upgrade.
2. **The clock.** "Nobody showed a receipt" proves something only if everyone looks in the same place, by the same clock, and nobody can delay or drop an answer.
3. **The bonds.** The full price is locked before the box moves. An operator could quietly unlock it for a partner, and the contract cannot.
4. **The deal.** The order number is the fingerprint of the terms, and the money waits under that number. Change one letter and it is a different order, with no signatures and no money.

**Why can none of them simply host it?** Because each of them is a party, and the host would decide its own cases. On [ONDC](https://en.wikipedia.org/wiki/Open_Network_for_Digital_Commerce), India's open commerce network, this is not a thought experiment: the buyer's app, the seller's app and the delivery company are different businesses, so there is no single platform to ask.

**What the blockchain cannot do.** It cannot look inside a box. People and seals do that, with their own money behind what they sign.

## How the box is tied to its record

A contract cannot see a parcel, so a fact about the real world has to come in from outside. That is called an oracle, and it is usually one company's scanner. Baton's oracle is the box itself and two people who want opposite things, and each of them pays for a lie.

| Who vouches | For what | If they lie or fail |
|---|---|---|
| The seal | "This is the box that was packed for this order, and I was at this handover" | If somebody opened the box, the seeds have moved, and the next phone sees which ones. A photo has the right pattern but it is flat, and the phone sees that too |
| The person taking the box | The seal, the weight, and the item if they opened it | They have just taken responsibility for a bad box, so they have every reason to look |
| The person giving the box | That they handed over that box | They cannot do it alone. Without the other signature they are still responsible |
| Three reviewers | Cases that no signature can settle | Everyone accepted the same three before money moved, and two must agree |

**The seal is a pinch of mustard seeds.** The seller scatters them in a printed square right across the opening and puts clear tape on top. Nobody can lay them the same way twice, and opening the box moves them. The phone turns the way they fell into a signing key, and the address of that key is part of the terms. The seeds cost a few paise, and there is no chip.

Anyone who has seen a seal can make its key again, so the key says *which* box this is. Whether the seal is still whole is a question for the phone of the person taking the box, because that person pays if it is not. Real seeds stand about a millimetre above the paper, so they shift when the phone tilts. A photo does not.

| 24 seals each, drawn by a computer | Accepted |
|---|---:|
| Whole, with careful pictures | 24 |
| Whole, with poor pictures | 24 |
| Whole, with bad pictures | 24 |
| A printed photo of the seal | 0 |
| One seed in ten moved | 0 |
| One seed in twenty moved | 0 |
| Cut open and joined 0.4 mm off | 0 |
| Cut open and joined 0.2 mm off | 0 |
| Another seal | 0 |

**Light is what fools a camera.** So we also made pictures in which a computer follows every ray of light, from the lamp through the tape to the seeds and back, with the shadows and the shine that real light makes. One phone learned each seal in one kind of light. Another phone, with another lens, looked at it in another light, from 15 to 25 cm away.

![One seal in six kinds of light: office lamps, a tube light, a window, the sun, a bulb and the phone's own lamp](docs/images/light.jpg)

All 48 whole seals were accepted. All 48 photos and all 48 that had been cut and joined 0.2 mm off were refused, and so were 46 of the 48 in which one seed in twenty had moved. These pictures also showed us mistakes that simpler ones had hidden, and we fixed them.

A computer made all of these pictures. **Real seeds and real phones still have to be tried.** `npm run seal` and `npm run light` measure it again, and `npm run film` reads films of real seals from a phone, with the same code.

The seal has to sign **before** anyone opens the box, because opening it moves the seeds. So the seal signs the moment of the handover, and the two people then sign what they found. We got this wrong in our first version, and it matters in practice.

## It has to work at a real door

**The buyer pays in cash.** About [44% of orders](https://www.ibef.org/news/upi-overtakes-cash-on-delivery-on-india-s-d2c-websites-for-first-time) on Indian brands' own websites still are. Today the courier company collects the notes and the seller waits for them, [up to 10 to 12 working days](https://support.shiprocket.in/support/solutions/articles/43000538961) with Shiprocket. With Baton the courier keeps the notes, and in the same transaction the same amount leaves the courier's bond. Nobody carries the seller's money around, and nobody can run away with it.

**The courier has no money for a bond.** Then people who trust them put it up. The carrier has to keep at least a tenth as much of their own at stake, and that part is lost first. The backers earn rent from it, every second, and hold shares in the pool as ordinary tokens. They have to give notice before they leave, so nobody can run from a loss they see coming. Each pool is its own small contract, and to the main contract it is simply the carrier. Covering a ₹1,000 parcel for four days at 12% a year costs about ₹1.30.

**There is no internet.** The two phones show each other moving codes, and each keeps the signed receipt. The app opens without a signal too, and on a weak one (3G, simulated) its words are there after about four seconds. The contract hears about the receipt when either phone is online again, which has to be before the deadline.

**Nobody has a wallet.** A fingerprint or a face signs. The phone keeps the key, so not even our page can read it, and the contract checks the signature itself. The relay pays the gas. Anyone who has a wallet can use that instead.

**Somebody does not read English.** The phones speak Telugu, Hindi and English and can read every step aloud. We wrote the translations ourselves, and native speakers still have to check them.

**Nobody knows the courier.** The contract keeps a record for each seller and carrier: parcels carried, times found responsible, money behind them. It comes straight from the chain, so no company can polish it.

### How it fits into a real warehouse

| Today | With Baton |
|---|---|
| Parcels are scanned as they move | The same scan signs. A company registers its scanners once, and can stop a lost one |
| Flipkart's delivery partner [opens phones and laptops in front of the buyer](https://stories.flipkart.com/open-box-delivery-flipkart-customer-trust) | The same, and both of them sign what they saw |
| Delhivery's agents [check returns at the buyer's door](https://www.freepressjournal.in/amp/business/delhivery-partners-with-reliance-owned-ajio-to-improve-supply-chain-efficiency) | The same, and that signature refunds the buyer |
| The box is closed with tape | The same tape, over a pinch of seeds |

It does not need a whole marketplace to agree. One seller, one warehouse and one courier can start, with goods that are worth protecting, such as phones and watches. An honest warehouse gains too: today it can be blamed for a swap that happened after the box left, and with Baton it has the courier's signature.

Scanners work in the contract and its tests. The demo site uses phones and has no scanner app yet.

## How we know that it works

**One honest person against everybody else.** [`Every.t.sol`](contracts/test/Every.t.sol) plays disputes on the real contract the way a chess program plays a game. One person does what their phone says. All the others work together against them. They know the key of the seal, sign anything for each other with any date, hide receipts, empty their bonds and get their transactions in first. In every situation it tries every move they have, and the contract has to refuse the bad ones by itself.

<!-- every:start -->
| One honest person against everybody else | |
|---|---:|
| Situations | 123,150 |
| Moves tried in them | 4,432,597 |
| Endings | 39,398 |
| Endings where the honest person lost the item or its price | **0** |
| Endings where they lost the ₹500 for the reviewers, because the liar had no money here | 996 |
<!-- every:end -->

It covers routes with one to four carriers, paid in advance and in cash, with the seller, each carrier and the buyer in turn as the honest one. It takes for granted that their phone notices a broken seal, that their transactions arrive in time, that they have the ₹500, and that two of the three reviewers answer in time and never blame an honest person. The box goes to or from the honest person up to four times, and fewer on longer routes. `npm run every` runs it in about two minutes.

**It found a real hole, in six moves.** In a cash order, a courier and a buyer could both sign that a good phone was a brick. The reviewers could then name nobody but the seller. Now the contract remembers the carrier who signed, and the reviewers can name them. It is one of the stories on the site.

**Broken on purpose.** `npm run test:mutants` damages the contracts in 464 ways, one at a time. It drops conditions, moves limits by one, skips steps and leaves fields out of what people sign. A test notices every one.

**Whole journeys.** Another 152 contract tests include 39 attacks and random orders, with a check after every step that every rupee belongs to somebody. 99 app tests play up to five separate devices with their own keys and their own internet. 22 tests drive a real browser with a pretend camera and a pretend fingerprint reader. The same 22 also pass in WebKit, the engine that iPhones use (`npm run test:safari`, on a Mac).

**The basics.** Nobody has special rights, because there is no owner and no admin. Every function that moves money is protected against re-entry. A payment that cannot be delivered waits to be collected, so one bad address cannot freeze an order. A signature counts for one order, in one contract, on one chain.

Nobody but us has reviewed this code, so it should not hold real money.

## What it costs

Measured from real transactions on a local chain with `npm run gas`.

<!-- gas:start -->
| Step | Gas |
|---|---:|
| The buyer pays | 151,127 |
| The delivery is recorded | 79,643 |
| The contract pays out | 57,720 |
| **An honest order, three transactions** | **288,490** |
| The same order, paid in cash at the door | 250,785 |
| Paying the seller early | + 136,850 |
| A return: refunded at the door, then signed for by the seller | + 261,121 |
| A whole dispute: opened, two receipts shown, settled | + 270,018 |
| Each signature made with a fingerprint | + 20,892 |
| A wallet for a fingerprint, once for each person | 81,990 |
| Putting money behind a carrier | 164,092 |
<!-- gas:end -->

On 30 December 2026, with gas at 0.006 to 0.007 gwei on Base and ETH near ₹1.5 lakh, an honest order comes to **about 30 paise**, or about 45 paise if all four people sign with a fingerprint. On Ethereum itself it would have been about ₹18 that day. The relay pays it, so buyers, sellers and carriers never need gas.

A hundred thousand orders a day would use about 1.7% of Base's gas limit on that day, and a million would use about 17%. Beyond that, Baton would need its own chain or more batching.

## What stays private

**Public:** price, weight, deadlines, the addresses of the people in the order, each carrier's record, and fingerprints of the item and the photos. **Never on the chain:** names, phone numbers, home addresses, the product, its serial number, the photos, anybody's real fingerprint, or the receipts in between unless there is a dispute.

Phones lock the messages between them with a key that is only in the QR code. Our relay sees the terms and the receipts, which it needs in order to speak up for someone whose phone is off. It cannot read the product, the serial number or the photos.

The item is hashed with a random salt, so nobody can find the product by hashing a catalogue. A buyer's phone makes a new key for each order, so purchases cannot be linked, unless the buyer chooses to sign with their own wallet. Sellers and carriers keep one address on purpose, because their record is worth something. The price of that is that anyone can count their parcels.

## What Baton cannot do

- **Stop a seller from packing a fake.** Open the box at the door, where two people see it. If you open it alone, only the reviewers can help you.
- **See through a lie that two people sign.** Then the reviewers have to find out who it was. An honest person who calls them can lose the ₹500 fee, if the liar has no money here.
- **Work without money behind it.** Each carrier locks the full price while the parcel is on the road. A carrier with 1,000 parcels a day at ₹800, three days each, has about ₹24 lakh locked. Other people can put in most of it. If they earn 12% a year, that adds about 80 paise to each parcel, or ₹20 to a ₹20,000 phone.
- **Know that the cash is real.** The courier counts the notes before signing.
- **Feel the seal for you.** A copy printed as high as real seeds can fool a camera. A finger notices, so the phone asks for one. A very careful cut, joined to within a tenth of a millimetre and with only two or three seeds moved, can get past both.
- **Pay in real rupees yet.** The demo uses play money. The contract takes any token that can be paid by signature, as USDC can. Which rupee token could be used in India, and under which rules, is an open question.
- **Force a carrier to collect a return.** If nobody comes, the contract has nothing to judge.
- **Wait forever.** Someone has to show the receipt in time. Any copy works, and the relay's watchtower shows the ones it has. If both are gone, silence counts against the holder.
- **Make the reviewers right.** They are people. That is why they are asked only when no signature can settle it.

More in [docs/SECURITY.md](docs/SECURITY.md), including ten mistakes we found in our own design.

## Run it yourself

You need Node 24 or newer, on macOS or Linux (on Windows, use WSL).

```bash
npm install
npm run demo
```

That compiles the contracts, builds the site, starts a private chain and opens everything at http://localhost:4600. To use real phones, connect them to the same Wi-Fi and open **Use real phones**. The live camera, fingerprints and starting without internet need a secure address, so on a phone they work on the hosted site. On your own Wi-Fi the phone's camera app films the seal, and the page reads the film.

| Command | What it does |
|---|---|
| `npm test` | Type check, and all contract, app and browser tests. About two minutes |
| `npm run test:safari` | The browser tests again, in the engine that iPhones use. Needs a Mac |
| `npm run every` | Plays every dispute, one honest person against everybody else |
| `npm run test:mutants` | Breaks the contracts in 464 ways and checks that a test notices every one |
| `npm run gas` | Measures the gas table above and writes it into this file |
| `npm run seal` | Measures how often the seal is recognised, and how often it is fooled |
| `npm run light` | Measures the same in six kinds of light. Two minutes, and needs a Mac |
| `npm run film -- a.mov b.mov` | Learns a real seal from the first film and checks it in the others. Needs a Mac |
| `npm run video` | Films the site with real clicks and transactions, says what happens, and makes the video. Needs a Mac |
| `npm run voice` | Records those sentences in your own voice, for the video |
| `npm run pictures` | Takes the pictures in this file again, from the real site |
| `npm run keys` | Makes a test account in `.env` and shows where to send test ETH |
| `npm run deploy -- base-sepolia` | Puts the contracts on Base Sepolia and fills in the table in this file |
| `npm run verify -- base-sepolia` | Publishes the source code for the block explorers |
| `npm start` | Runs the relay and the site for the network named in `.env` |
| `npm run live` | Plays every story on the public network, and writes the links to the transactions into this file |
| `npm run document` | Makes [the project document](docs/Baton.pdf) from these files |

## What is in here

| Folder | What it holds |
|---|---|
| [`contracts/src`](contracts/src) | `Baton.sol` holds the money and decides who pays. `Types.sol` is what people sign. `Pools.sol` lets people put money behind a carrier. `Passkeys.sol` makes wallets that open with a fingerprint. `Batch.sol` joins several actions into one transaction. `TestRupee.sol` is play money |
| [`contracts/test`](contracts/test) | Every flow, every attack, every rule with the exact reason it refuses, random cheats on random routes, and the search through all disputes |
| [`shared`](shared) | What people sign, and how the seal is read. The site, the relay and the tests all use this one copy |
| [`server`](server) | The relay. It pays gas, passes messages between phones, and shows receipts for people whose phones are off |
| [`web`](web) | The site: the stories, the phones, the seal, the carriers and the explanation |
| [`test`](test) | Tests that run the whole system |
| [`docs`](docs) | [Architecture](docs/ARCHITECTURE.md) and [security](docs/SECURITY.md), everything we measured, and [the whole project on seven pages](docs/Baton.pdf) |

**Built with** Solidity 0.8.30, OpenZeppelin, Foundry, TypeScript, viem, React, Vite and Hono. The seal is read by our own code, with no image library.

## What is new

Baton builds on three things that already existed:

- **Signed pickups and drop-offs on a chain,** for example [PodOnChain](https://ethglobal.com/showcase/podonchain-86smz).
- **Sealing things with [a random mosaic of lentils](https://gwern.net/doc/www/dys2p.com/cf7c3ab86f54b96432e9114dbdebee382505a794.html),** an idea from dys2p, who compare photos by eye.
- **Recognising a random pattern again in spite of small errors.** Research calls this a physical unclonable function. It has been done with [blank paper](https://jhalderm.com/pub/papers/paper-oak09.pdf) and with [labels full of tiny particles](https://www.arxiv.org/pdf/2107.05439) that a phone can read.

We did not find anyone who uses them to decide who pays. Baton adds these:

- **Responsibility moves, not just the parcel.** There is always exactly one person who has to answer, on the way out and on the way back.
- **The box is its own oracle.** A pinch of seeds turns into a signing key. It signs before the box is opened, and the next phone sees when somebody has been inside.
- **Every parcel is fully covered.** A courier who disappears with a full van pays for every box in it.
- **Cash that cannot be stolen.** The courier's bond pays for the notes in the transaction that records the delivery.
- **People vouch with money, not with stars.** Backers put their own money behind a courier they know. The courier's part is lost first, so vouching for yourself with a second account gains nothing.
- **Everyone has one clock.** In a dispute each person has a fixed time in total, as in chess. A thief can only waste their own.
- **One signature buys.** The payment's one-time number is the order number, so paying and accepting the terms are the same act.
- **Fast payment and a return window at the same time.** A funder pays the seller at delivery. The buyer's money stays in the contract until the window ends.

### The Web3 tools, and the job each one has

| Tool | What it does here |
|---|---|
| A contract that nobody owns | Holds the price and the bonds, keeps the time, and decides |
| Signatures off the chain (EIP-712) | A handover costs nothing. As in a payment channel, the chain sees a receipt only when money has to move |
| A decentralised oracle | The seal on the box and two people who want opposite things, in place of one company's scanner |
| Payment by signature (EIP-3009, as in USDC) | The payment's one-time number is the order number. So one signature pays and accepts the terms, and leaves no open allowance behind |
| Token design | Every parcel is covered by a bond. Backers earn rent, the carrier's own money is lost first, and a funder earns 2% for paying early. There is no coin to sell |
| Shares in a pool (ERC-20) | Whoever stands behind a carrier can pass their part on |
| Wallets that open with a fingerprint (ERC-1271, P-256) | Buyers and couriers need no wallet app and no gas. A company's shared wallet comes in through the same door |
| NFTs | Not used, on purpose. An NFT can be sent to someone who never agreed to take it. The baton moves only when the next person signs |
| Zero-knowledge proofs | Not used yet. They could hide the price and the addresses. Everything more private than that never reaches the chain |

## Licence

[MIT](LICENSE)
