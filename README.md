# Baton

**Live site:** https://baton-dapp.onrender.com (on Base Sepolia, and you need no wallet)

**Video:** https://youtu.be/xSEj6VYRDWI (4 min 42 s). Jump to [the seal](https://youtu.be/xSEj6VYRDWI?t=25), [the thief](https://youtu.be/xSEj6VYRDWI?t=102), [the architecture](https://youtu.be/xSEj6VYRDWI?t=186) or [what Baton cannot do](https://youtu.be/xSEj6VYRDWI?t=265).

**Project document:** [Baton.pdf](docs/Baton.pdf), eight pages with the problem, the solution and the architecture. [Short abstract](#project-abstract)

**Contract:** [0x175913daa86826e394a2a4973ca266ed49f439a2](https://base-sepolia.blockscout.com/address/0x175913daa86826e394a2a4973ca266ed49f439a2?tab=contract) on Base Sepolia, a public test network. Its source code is there too. [All five contracts](#the-contracts)

**Run it yourself:** `npm install`, then `npm run demo`. It needs Node 24 and no settings. [All the steps](#run-it-yourself)

![Baton's front page asks: Who swapped the phone? Next to it is an open parcel with a brick in it, and a torn seal.](docs/images/home.jpg)

## Project abstract

**When a parcel goes wrong, the company that runs the warehouse usually decides who pays. Baton gives that job to a smart contract.**

One rule settles every case:

> You are responsible for a parcel until you show that the next person signed for it in good condition.

Each time the box changes hands, three signatures make a receipt: the seal on the box, the person taking it and the person giving it. The receipts stay on people's phones. They reach the blockchain only when money has to move. Whoever cannot show the next receipt pays, from money they locked before the parcel left the shop.

Built for the Blockchain Hackathon at Elan, IIT Hyderabad. Theme: Trust in Centralized E-Commerce Fulfillment Networks. **Track 3, Returns and Disputes.**

[![Tests](https://github.com/sanjeevkurma867-maker/baton/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/sanjeevkurma867-maker/baton/actions/workflows/test.yml) GitHub runs the tests again after each change.

**It is designed for real warehouses and real doors in India:**

- **The seal is a pinch of mustard seeds** under clear tape. Phones turn the way they fell into a signing key, and see when somebody has been inside.
- **Cash on delivery works.** The courier keeps the notes, and in the same transaction the same amount leaves the courier's bond. So nobody can run away with the seller's money.
- **It works with no internet and no wallet,** with a fingerprint, in Telugu, Hindi and English, read aloud.
- **It keeps up with a conveyor belt.** A camera reads each seal while the box moves past, and the scanners of both companies sign. Those handovers cost no gas.
- **A courier with no money can start,** because people who trust them can stand behind them, for rent.
- **A computer has played 4.4 million moves against one honest person.** That person never lost the item or its price.

## Try it

| Open | What you can do |
|---|---|
| [**Play**](https://baton-dapp.onrender.com/#/play) | Choose who cheats in one of thirteen stories: the seller, the warehouse, the courier, the buyer, or two of them together. Each one sends real transactions, and then lets you try to escape as the cheat |
| [**Warehouse**](https://baton-dapp.onrender.com/#/warehouse) | Run a conveyor belt with six sealed boxes, one of which somebody has opened. Then lose a scanner and two parcels, and see who pays. Below it, put in the numbers of a real warehouse and see what Baton would cost |
| [**Use real phones**](https://baton-dapp.onrender.com/#/phones) | Put a box on the table and hand it over with your own phones, in English, Telugu or Hindi, with or without internet |
| [**The seal**](https://baton-dapp.onrender.com/#/seal) | Try to fool the seal with a photo, a knife or a new one |
| [**Carriers**](https://baton-dapp.onrender.com/#/carriers) | See every carrier's record, or put money behind one |

You need no wallet, no account and no test money.

![A story on Baton's page. The courier has opened the box, and the buyer's phone shows which seeds of the seal have moved. The buyer does not sign.](docs/images/play.jpg)

![A conveyor belt on Baton's page. A camera reads the seal of each box. Two boxes are signed for, a third stands to the side because some of its seeds have moved, and the fourth is under the camera.](docs/images/warehouse.jpg)

| The seal is checked, in Telugu | No internet: phones read each other's codes | Anyone can look up a courier |
|:---:|:---:|:---:|
| <img src="docs/images/seal.jpg" width="230" alt="A phone in Telugu. The camera sees the seal, and every seed has a yellow mark because it is where it should be."> | <img src="docs/images/codes.jpg" width="230" alt="A phone in Telugu with no internet. It shows its signature as a moving code for the other phone to read."> | <img src="docs/images/carrier.jpg" width="400" alt="A courier's public record: 22,500 rupees behind them, 2,500 of it their own, one parcel delivered, never found responsible."> |

### The contracts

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
**All thirteen stories have been played on Base Sepolia** through the [live site](https://baton-dapp.onrender.com), on 1 January 2027, in a real browser, with real clicks, and all of them at the same time.
Then the pages of four phones took one order to the door and back. The computer pressed their buttons and pretended their fingerprints, and everything after that was real:
55 transactions, and together they cost 0.000073 test ETH. `npm run live` plays them again.

<details><summary><b>Open any of the transactions</b></summary>

| Who cheats | How it ended | Transactions |
|---|---|---|
| Everyone is honest | The return window ends quietly | [1](https://sepolia.basescan.org/tx/0x61d84708e1c1e3bc6fc65619c988d09f1fbc5a08d4bad3ffced4ba4e975fdea8) [2](https://sepolia.basescan.org/tx/0xb84f65defc9a878dec9fe171488b2a37db76d9adbe4f1d33aa07840fc8b75fa4) [3](https://sepolia.basescan.org/tx/0x2daf73d6c1585ea5abf8a0916cc923380dbe5cf916b454a52ca2d0cdf193a4ec) |
| Nobody knows the courier | The seller still gets ₹20,000 | [1](https://sepolia.basescan.org/tx/0x8f5035d6c576ac752b24063470a112850b2a48f28b9538b5b15a5843ff3eb71e) [2](https://sepolia.basescan.org/tx/0x09f0740e92619225358a4a15874fca01317f9af4162f7a5bea7bc90b3f3bdbf6) [3](https://sepolia.basescan.org/tx/0xa3c116670b48ffcf81bfe4d7fa874873e1f34b9cff371a6ea9893946d15bcd02) [4](https://sepolia.basescan.org/tx/0x845c0e9c4418d50d41550f94d198f21e29ebdee98bc88c295aea5b00d5d206b3) |
| The courier and the buyer lie together | Two of three reviewers name the courier | [1](https://sepolia.basescan.org/tx/0xa8869ff282d6d37dc055898ef0aaab9dd045c8ac9db89dc1e114b0b29cf36706) [2](https://sepolia.basescan.org/tx/0x44e4b9c672f0984ee463d1949054c2cd63ca5ef0bde6517e3d34030aec7e0f30) [3](https://sepolia.basescan.org/tx/0xf4de91255c803c4a82957f8209da3de8f595dd066243383501d6ecbc62fdc2b7) [4](https://sepolia.basescan.org/tx/0x8fe1cd4be6231580193ba58dfea5d3821fd15731116ef8d713c8750e9bd47dd0) |
| The seller ships a brick | The buyer gets ₹20,000 back | [1](https://sepolia.basescan.org/tx/0xd315c8e86b150286348ce99cc1d69b563c39504ece0a4b405de02bb23745b654) [2](https://sepolia.basescan.org/tx/0x45fd060eda1e203a4f6fba2d1dbc04dfd4163a2cba3dd94c639e97a6829cee69) [3](https://sepolia.basescan.org/tx/0x85b7edb4278c8070b1da1859dbecd6dfae858156158dcccd4a270b3aa1c2a38a) |
| The seller ships a brick, and nobody sees it opened | Two of three reviewers name the seller | [1](https://sepolia.basescan.org/tx/0x05bf4ce6205de18f2abef9c0526757ae825bb6017b98b8200ae62984cbb96d0c) [2](https://sepolia.basescan.org/tx/0x0f788eaa2ee03361506eea68668cb1855f20cd806f4908c52105a79b54be0e20) [3](https://sepolia.basescan.org/tx/0xa8396aedb3caf696a20dae7da43f724003a44f4e0c5c690a43917f7c0aa20baa) [4](https://sepolia.basescan.org/tx/0xf7f971d21f3f26c22ee978235e311c23fd821f7c291ca34857780ebb26836b7b) |
| The warehouse sends a look-alike from another shelf | The warehouse pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x2945f638a8be433c8c428d3758fb3a81974962df3d12a4bc51d3d0e1f7908313) [2](https://sepolia.basescan.org/tx/0xda0e8e9067a266d021559f66e6f6f8d1248676dbe85a7905dd246ec75f0813e3) [3](https://sepolia.basescan.org/tx/0x28d6f9001ddbd750d4d8bca02be713df0d13dc4ded5e0bcf49051fbb3e3ee3ab) |
| The warehouse prints a copy of the seal | The warehouse pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x539d718e3204e77a4aefc01b789937121621acebc2ffa562773742d0bbd26209) [2](https://sepolia.basescan.org/tx/0x237517d6b9ce634bf50037b7f835fa3a57f21316f4209ee1bcd60879ee0ba42a) [3](https://sepolia.basescan.org/tx/0x937455617c373048b7041c6feab55f09dc74048a7353398c2b7fd4c5c960c1e5) |
| The warehouse loses a return | The warehouse pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x312ab05e83bb5b240bc38544b286e6f59112c44650a39441a0a657a61046cf1f) [2](https://sepolia.basescan.org/tx/0xa0dee6207523be87b642c6b5b47fe0424de2dc8bfe5dd9125d9d3342dadb8fbd) [3](https://sepolia.basescan.org/tx/0x00870987031e2c713e5ea3e49211c501e42109f8a3700b69b5d69907286353ce) [4](https://sepolia.basescan.org/tx/0x657ea512ca7c52bb50fdc0be236fa986f374fb7ccdac020a08b03ea475d6ec7f) [5](https://sepolia.basescan.org/tx/0xceb907fc675de415a1697b7fcbfeb89692b7dd34d0130aa7d7c064cd333d31dc) |
| The courier swaps the phone on the way | The courier pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x85f32f133a22068951fd678f39d01104b05741a1bb917bf0e6417508a390531a) [2](https://sepolia.basescan.org/tx/0x4b55d5abe79709595c2c0f4f100d488843f218abf686c584bf53e9411d1f45a9) [3](https://sepolia.basescan.org/tx/0x677664f129639e1aa50d26038a77d65f5e69a636fca84fe46707fb2c534d20c7) |
| The courier keeps the buyer's cash | The courier keeps the cash, and that is fine | [1](https://sepolia.basescan.org/tx/0xa1bfb9d5ccdacca91a9d8919199e98af7328f3479b1d80474874c57a8bc53c97) [2](https://sepolia.basescan.org/tx/0x3021d59f41332aa2a8c622bd32b30bff52d6d97253186d07d46bc4dcce784f34) [3](https://sepolia.basescan.org/tx/0x798089fcab922b86ca884e87c271a712102511f9c20cdad9d5713b0707e1dda7) |
| The courier signs for a return without looking | The courier pays the seller ₹20,000 | [1](https://sepolia.basescan.org/tx/0x137d9c94ada66fc82ca3ca9dfbccad46a81bddf663c270742b3458268cf90b1b) [2](https://sepolia.basescan.org/tx/0x77fe2d8b308a4f16952d057a6e3cfce1f8958277c858641724caaddeeba06c89) [3](https://sepolia.basescan.org/tx/0x9518f2025e4e1b5ad5f67bf1360891703a884049ae7a286a9b7d3520578e173a) [4](https://sepolia.basescan.org/tx/0x3d5be1707b0a3261f736ed14122fc298f661b8fae636182e469cafa0179fe55f) [5](https://sepolia.basescan.org/tx/0xf926fc8be5b95364222a5d1ab076987969b17a8ca6c4a5c9536b2167cc9376c4) |
| The buyer returns a brick | The seller keeps the money | [1](https://sepolia.basescan.org/tx/0x73e9cd71a88a4b520e2d7b465bc48e64b8864d5103da1b80026a64108326066f) [2](https://sepolia.basescan.org/tx/0x1ff6b1d3b0ab3ee5d163f68ea9c690280cb0e1d9e5b646f415918219dfc16d1a) [3](https://sepolia.basescan.org/tx/0x786deb840dafc34bbb650bba251a1d7e369919cb32c108dabdd94ddc4f975d81) |
| The buyer says it never came | The seller is paid ₹20,000 | [1](https://sepolia.basescan.org/tx/0xbc1e4fe139e1cfd9fbe2a7afcdc7991cfc3c049aeec8aa2226d31cc54c7e87e2) [2](https://sepolia.basescan.org/tx/0xf286e1ffc5d4784a97ed1b0f44a39b07b2ced1789133b3f891c1896cb184e1a9) [3](https://sepolia.basescan.org/tx/0x3497d9e65127fc5f2de8dbd655719deccb9f8e71e4ba6916e26c7a0e6f567ec4) [4](https://sepolia.basescan.org/tx/0xbaf403304d68abc34561e003f9c21dcd504530bdb34f7a6918825dda77fc32ec) |
| Cash at the door, and the buyer sends it back | The item went back to the seller | [1](https://sepolia.basescan.org/tx/0xb337b6d04714740a7e9bf6bd5e5218d83f4253e1922ffb2111109f4291d00b16) [2](https://sepolia.basescan.org/tx/0xed2d03d7d58188684b3570f3c3b2ba348ec743c5735e42afbc36c34160a16747) [3](https://sepolia.basescan.org/tx/0xf339f2bb0a7256de74c294e4f00efaa0f674d4c372b2ecea9b0fc3c7b8b21cae) [4](https://sepolia.basescan.org/tx/0xb48c391521a111518fb60e30d571938d7838c0f826e5590aba7fec06e016113b) [5](https://sepolia.basescan.org/tx/0x74e7e771e1e68b604d6804a0eef8f77c38653e8fe3600c87260d5ca08099d468) [6](https://sepolia.basescan.org/tx/0xd330ba2342780265a626c8663ddd951d04d21145bd69db8bda44254d57a47857) [7](https://sepolia.basescan.org/tx/0x6de73e14ff394b36ad04c1cf8698c6fa510f8c6275df9b01ffb87c8e0a624f73) [8](https://sepolia.basescan.org/tx/0xd7ce1c21419afc8dc7cd3ecc22e6476a2e9f463f3b1c3dbc58e053bcf559e5c5) |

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
| Would it fit into a real warehouse? | Yes. A camera over the belt reads the seals while the boxes move, and the scanners that are there already sign. Those handovers cost no gas | [The warehouse](#how-it-fits-into-a-real-warehouse), [the door](#it-has-to-work-at-a-real-door) |
| Is it worth the money? | For an ₹800 parcel it costs about ₹2.90, so it pays for itself if it prevents one loss in 277 parcels | [The sum](#what-a-warehouse-would-pay) |
| How safe is it, and what can it not do? | A computer played 4.4 million moves against one honest person, who never lost the item or its price. The limits are written down too | [How we know](#how-we-know-that-it-works), [limits](#what-baton-cannot-do), [security](docs/SECURITY.md) |
| Who can see what, and what does it cost? | Names, addresses, the product and the photos never reach the chain. An honest order costs about 30 paise | [Privacy](#what-stays-private), [costs](#what-it-costs) |
| What is new, and which Web3 tools does it use? | The box signs for itself, responsibility travels with it, and the courier's bond pays for the cash at the door | [What is new](#what-is-new) |
| How do the parts fit together? | Phones sign, a relay pays the gas, and the contract decides | [Architecture](docs/ARCHITECTURE.md), or [everything as a PDF](docs/Baton.pdf) |

## The problem

A seller sends stock to someone else's warehouse. From then on, other people hold the goods, and one company runs the warehouse, keeps the records, holds the money and judges the claim.

**It happens every day.** In 2025 India's National Consumer Helpline received [5,11,198 complaints about online shopping](https://sansad.in/getFile/lsapps/loksabhaquestions/annex/188/AU4041_1jbDze.pdf?source=lsapps). In 79,818 of them nothing had been delivered, and in 75,426 it was the wrong product. That is 425 a day, and it is only one of the places where people can complain. Another 61,056 had got no refund or replacement.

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

**The belt does not stop for a signature.** Nobody in a warehouse has time to take out a phone for every box. So a camera hangs over the belt. While the box moves past, the camera sees the seeds from one side first and from the other side later, which is what a phone sees when somebody tilts it. The seal signs, then the scanners of both companies, and the blockchain hears nothing of it. A box that the camera does not like runs back once. If it still looks wrong, it goes to the side and a person looks at it.

You can run that belt on the page [Warehouse](https://baton-dapp.onrender.com/#/warehouse). Your own browser reads the seals there, and the contract decides at the end.

<!-- belt:start -->
| Camera over the belt | Speed | Boxes an hour | Whole seals that passed | Others that passed | Time to read |
|---|---:|---:|---:|---:|---:|
| A phone, 30 pictures a second | 0.3 m/s | 4,000 | 24 of 24 | 0 of 96 | 0.29 s |
| A phone, 30 pictures a second | 0.5 m/s | 6,700 | 24 of 24 | 0 of 96 | 0.27 s |
| A camera for factories, 100 a second | 0.5 m/s | 6,700 | 24 of 24 | 0 of 96 | 0.14 s |
| A camera for factories, 100 a second | 1.0 m/s | 13,300 | 24 of 24 | 0 of 96 | 0.10 s |
<!-- belt:end -->

The others were photos of a seal, seals with one seed in ten moved, seals that were cut and joined 0.4 mm off, and seals of other boxes. A computer drew all these pictures too, with the blur of the movement, the shine of the lamp and the noise of a camera. A real belt shakes and real tape gets dirty, so **it still has to be tried in a real warehouse**. `npm run belt` measures it again.

**A lost scanner is stopped with one signature.** The contract believes nothing that it signs from then on. What it signed before still counts, so a company cannot use a theft as an excuse.

It does not need a whole marketplace to agree. One seller, one warehouse and one courier can start, with goods that are worth protecting, such as phones and watches. An honest warehouse gains too: today it can be blamed for a swap that happened after the box left, and with Baton it has the courier's signature.

### What a warehouse would pay

For a parcel of ₹800 that is three days on the road, with money at 12% a year:

| What | For each parcel |
|---|---:|
| Rent for two bonds of ₹800, from the warehouse and the courier | ₹1.58 |
| Label, tape and seeds (our guess) | ₹1.00 |
| Gas for the order, on 30 December 2026 | ₹0.30 |
| **Together** | **₹2.88** |

So it pays for itself if it prevents one loss in 277 parcels. The camera over the belt comes once on top of that, and a phone on an arm is enough to begin with. On the page [Warehouse](https://baton-dapp.onrender.com/#/warehouse) you can put in your own numbers.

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

**Whole journeys.** Another 152 contract tests include 39 attacks and random orders, with a check after every step that every rupee belongs to somebody. 104 app tests play up to five separate devices with their own keys and their own internet. 25 tests drive a real browser with a pretend camera and a pretend fingerprint reader. The same 25 also pass in WebKit, the engine that iPhones use (`npm run test:safari`, on a Mac).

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
- **Say when a stolen scanner signed.** The thief can write an earlier time on a receipt, if whoever gives the box away signs the same lie. So a company should stop a lost scanner at once.
- **Know that the cash is real.** The courier counts the notes before signing.
- **Feel the seal for you.** A copy printed as high as real seeds can fool a camera. A finger notices, so the phone asks for one. A very careful cut, joined to within a tenth of a millimetre and with only two or three seeds moved, can get past both.
- **Pay in real rupees yet.** The demo uses play money. The contract takes any token that can be paid by signature, as USDC can. Which rupee token could be used in India, and under which rules, is an open question.
- **Force a carrier to collect a return.** If nobody comes, the contract has nothing to judge.
- **Wait forever.** Someone has to show the receipt in time. Any copy works, and the relay's watchtower shows the ones it has. If both are gone, silence counts against the holder.
- **Make the reviewers right.** They are people. That is why they are asked only when no signature can settle it.

More in [docs/SECURITY.md](docs/SECURITY.md), including ten mistakes we found in our own design.

## Run it yourself

You need Node 24 or newer, on macOS or Linux (on Windows, use WSL). There is nothing else to install, and nothing to configure.

```bash
git clone https://github.com/sanjeevkurma867-maker/baton
cd baton
npm install
npm run demo
```

That compiles the contracts, builds the site, starts a private chain and opens everything at http://localhost:4600. To use real phones, connect them to the same Wi-Fi and open **Use real phones**. The live camera, fingerprints and starting without internet need a secure address, so on a phone they work on the hosted site. On your own Wi-Fi the phone's camera app films the seal, and the page reads the film.

### Settings, for a public network

To run the same site on Base Sepolia, with the contracts that are there already:

```bash
npm run keys
npm run build
npm start
```

The first command makes a new test account, keeps it in a file called `.env`, and says where to get free test ETH for it. Git ignores that file. These are the settings in it, and [.env.example](.env.example) explains them too:

| Setting | What it is for |
|---|---|
| `RELAYER_KEY` | The account that pays the gas for everyone who uses the site. It has no special rights |
| `DEPLOYER_KEY` | The account that puts contracts on the network. You need it only for contracts of your own, with `npm run deploy -- base-sepolia` |
| `NETWORK` | `base-sepolia`, `sepolia` or `local` |
| `RPC_URL` | Your own node, if the public one is slow. You can leave it out |

To put the site online, [render.yaml](render.yaml) tells Render how to build and start it. That is how the live site runs.

### All the commands

| Command | What it does |
|---|---|
| `npm test` | Type check, and all contract, app and browser tests. About two minutes |
| `npm run test:safari` | The browser tests again, in the engine that iPhones use. Needs a Mac |
| `npm run every` | Plays every dispute, one honest person against everybody else |
| `npm run test:mutants` | Breaks the contracts in 464 ways and checks that a test notices every one |
| `npm run gas` | Measures the gas table above and writes it into this file |
| `npm run seal` | Measures how often the seal is recognised, and how often it is fooled |
| `npm run belt` | Measures the same on a conveyor belt, with two cameras at three speeds, and writes the table above. Two minutes |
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
| [`docs`](docs) | [Architecture](docs/ARCHITECTURE.md) and [security](docs/SECURITY.md), everything we measured, and [the whole project on eight pages](docs/Baton.pdf) |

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
