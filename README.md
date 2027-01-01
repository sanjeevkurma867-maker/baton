# Baton

![Baton's front page asks: Who swapped the phone? Next to it is an open parcel with a brick in it, and a torn seal.](docs/images/home.jpg)

**When a parcel goes wrong, the company that runs the warehouse usually decides who pays. Baton gives that job to a smart contract.**

One rule settles every case:

> You are responsible for a parcel until you show that the next person signed for it in good condition.

Each time the box changes hands, three signatures make a receipt: the seal on the box, the person taking it and the person giving it. The receipts stay on people's phones. They reach the blockchain only when money has to move. Whoever cannot show the next receipt pays, from money they locked before the parcel left the shop.

Built for the Blockchain Hackathon at Elan, IIT Hyderabad. Theme: Trust in Centralized E-Commerce Fulfillment Networks. **Track 3, Returns and Disputes.**

**It is designed for a real door in India:**

- **The seal is a pinch of mustard seeds** under clear tape. Phones turn the way they fell into a signing key, and see when somebody has been inside.
- **Cash on delivery works.** The courier keeps the notes, and the courier's bond pays the seller in the same transaction.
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

| If you want to know | Read |
|---|---|
| Whether this needs a blockchain at all | [Why this needs a blockchain](#why-this-needs-a-blockchain) |
| How a cardboard box is tied to a record on a chain | [How the box is tied to its record](#how-the-box-is-tied-to-its-record) |
| Whether it would work outside a demo | [It has to work at a real door](#it-has-to-work-at-a-real-door) |
| How safe it is, and what can go wrong | [How we know that it works](#how-we-know-that-it-works), [What Baton cannot do](#what-baton-cannot-do), [Security](docs/SECURITY.md) |
| What it costs, and who can see what | [What it costs](#what-it-costs), [What stays private](#what-stays-private) |
| How the parts fit together | [Architecture](docs/ARCHITECTURE.md) |
| What is new about it | [What is new](#what-is-new) |

## The problem

A seller sends stock to someone else's warehouse. From then on, other people hold the goods, and one company owns the warehouse, keeps the records, holds the money and judges the claim.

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

**Whole journeys.** Another 152 contract tests include 39 attacks and random orders, with a check after every step that every rupee belongs to somebody. 94 app tests play up to five separate devices with their own keys and their own internet. 20 tests drive a real browser with a pretend camera and a pretend fingerprint reader. The same 20 also pass in WebKit, the engine that iPhones use (`npm run test:safari`, on a Mac).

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

## What is in here

| Folder | What it holds |
|---|---|
| [`contracts/src`](contracts/src) | `Baton.sol` holds the money and decides who pays. `Types.sol` is what people sign. `Pools.sol` lets people put money behind a carrier. `Passkeys.sol` makes wallets that open with a fingerprint. `Batch.sol` joins several actions into one transaction. `TestRupee.sol` is play money |
| [`contracts/test`](contracts/test) | Every flow, every attack, every rule with the exact reason it refuses, random cheats on random routes, and the search through all disputes |
| [`shared`](shared) | What people sign, and how the seal is read. The site, the relay and the tests all use this one copy |
| [`server`](server) | The relay. It pays gas, passes messages between phones, and shows receipts for people whose phones are off |
| [`web`](web) | The site: the stories, the phones, the seal, the carriers and the explanation |
| [`test`](test) | Tests that run the whole system |
| [`docs`](docs) | [Architecture](docs/ARCHITECTURE.md) and [security](docs/SECURITY.md), and everything we measured |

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
- **Not an NFT.** An NFT can be sent to someone who never agreed to take it. The baton moves only when the next person signs, and it costs nothing until there is a dispute.
- **Fast payment and a return window at the same time.** A funder pays the seller at delivery. The buyer's money stays in the contract until the window ends.

## Licence

[MIT](LICENSE)
