# Architecture

One sentence first: **people sign receipts between themselves, and a contract that belongs to nobody turns the missing receipt into a payment.**

## The parts

```mermaid
flowchart LR
    subgraph people["Phones and scanners"]
        S[Seller]
        W[Warehouse]
        C[Courier]
        B[Buyer]
    end
    T["Seal on the box<br/>mustard seeds that make a key"]
    R["Relay<br/>mailbox, gas, watchtower"]
    N["Public node"]
    K["Baton<br/>holds the money and decides"]
    P["Pool<br/>money behind one carrier"]
    H["People who trust the carrier"]
    T -- "a camera reads the seeds" --> people
    people -- "locked messages" --> R
    people <-. "moving codes, with no internet" .-> people
    R -- "signed actions" --> K
    people -. "the same actions, from any wallet" .-> K
    H -- "stand behind" --> P
    P -- "is the carrier's bond" --> K
    K --> N
    N -- "state and events" --> people
```

| Part | What it does | What it cannot do | If it disappears |
|---|---|---|---|
| **Baton** (`contracts/src/Baton.sol`) | Holds the price and the bonds, keeps the deadlines, checks every signature, pays | Look inside a box | It cannot. No owner, no pause, no upgrade |
| **Pools** (`contracts/src/Pools.sol`) | Lets people put money behind a carrier, and pays them rent for it | Pay backers more than there is | The same: nobody owns them |
| **Passkeys** (`contracts/src/Passkeys.sol`) | Says whether a fingerprint's signature is good | Move money or call anything | The same |
| **Phones** (`web/src/phones`) | Make and keep their own keys, read the seal, check what others signed, sign, keep the receipts | Act for anyone else | Any copy of a receipt works, from any device |
| **Scanners in a warehouse** (`web/src/warehouse`) | Read the seals of boxes that do not stop, and sign for the company that has named them | Pass a box that they are not sure about, or sign after they were stopped | People use their phones |
| **Seal** (`shared/seal`) | Turns seeds under clear tape into a key that signs once per handover | Say what is in the box | The next person refuses the box |
| **Relay** (`server/app.ts`) | Pays gas, passes messages, shows receipts for people whose phones are off | Forge, change or read the locked messages, or decide anything | Phones show each other codes, and send their receipts from any wallet |
| **Public node** | Lets anyone read the contract | Change what is there | The app switches to a second one |

## An order from start to finish

```mermaid
sequenceDiagram
    participant S as Seller
    participant W as Warehouse
    participant C as Courier
    participant B as Buyer
    participant K as Baton contract
    S->>W: the terms, signed
    S->>C: the terms, signed
    W->>S: signs the same terms
    C->>S: signs the same terms
    B->>K: open: one signature accepts the terms and pays
    Note over K: price held, and locked again in both bonds
    S->>W: box, receipt 1 (seal, warehouse, seller)
    W->>C: box, receipt 2 (seal, courier, warehouse)
    C->>B: box, receipt 3 (seal, buyer, courier)
    C->>K: confirmDelivery with receipt 3
    Note over K: bonds are free, the return window starts
    K->>S: advance: a funder's money, minus the seller's discount
    Note over K: the return window ends
    K->>S: finalize: the price, to the seller or the funder
```

Receipts 1 and 2 never touch the chain. That is why an honest order costs three transactions however many hands the box passes through.

**If the buyer pays at the door,** `open` takes no money and the buyer only signs the terms. Receipt 3 then names the exact amount of cash. When the contract takes that receipt, it frees the courier's bond and moves the same amount out of it. From there on the order is like any other: the contract holds the price, a funder can pay the seller at once, and a return is refunded, in tokens or in banknotes. If the courier hands banknotes back, the contract puts the same amount back into the courier's bond.

## A dispute

```mermaid
sequenceDiagram
    participant B as Buyer
    participant K as Baton contract
    participant S as Seller
    participant W as Warehouse
    participant C as Courier
    B->>K: openCase, after the delivery date
    Note over K: the seller holds the baton
    S->>K: pass, with receipts 1 and 2
    Note over K: now the courier holds it, and the courier's clock runs
    Note over C: no receipt to show
    B->>K: expire, after the deadline
    K->>B: the price goes back
    K->>S: the price, out of the courier's bond
```

Here the buyer sends `openCase` and `expire`, but anybody can. The money goes to the same people whoever sends them.

**Everyone has one clock for the whole case, as in chess.** Showing a receipt stops yours and starts the next person's. If the baton comes back to you, your clock goes on from where it stopped. A box can go back and forth many times before it is lost, so a thief may have a pile of old receipts. Showing them one by one only uses up the thief's own time. Whoever answers with their newest receipt is never asked again.

Three things can end it sooner:

- **The final signature.** If the buyer (or, on a return, the seller) signed for the box, that one receipt settles the case by itself, even if receipts in between are lost.
- **Two people report the wrong item** under a whole seal (`reportWrongContents`). Nobody could reach inside, so the baton goes to whoever closed the box. The contract remembers the carrier who signed the report, and if it was a lie, the reviewers can name that carrier.
- **The holder asks the panel** (`escalate`), for example when the next person refuses a good box.

## When nobody takes the box

The buyer is not at home, or refuses it. The courier takes it back the way it came, and each person signs for it again, as on the way out. When the seller has it, the seller calls the order off (`cancel`), the buyer is refunded and the carriers' bonds are free. If the seller does nothing, anyone can open a case after the delivery date. The receipts lead back to the seller, and the contract refunds the buyer.

Without those signatures "it could not be delivered" is only a claim, and the courier is still responsible.

## States

```mermaid
stateDiagram-v2
    [*] --> Open: the buyer signs, and pays now or at the door
    Open --> Delivered: the buyer signs for the box
    Open --> Closed: cancelled, or a case is settled
    Delivered --> Closed: the return window ends, or the panel decides
    Delivered --> Returning: a carrier collects the return
    Returning --> Closed: the seller signs, or a case is settled
```

`Open` and `Returning` can have a case going on (stage `Baton`). Any of the three can be in front of the reviewers (stage `Panel`).

## What people sign

Everything is an EIP-712 message bound to this chain and one contract, so a signature is useless anywhere else.

| Message | Signed by | What it says |
|---|---|---|
| `Terms` | Seller, every carrier, and a buyer who pays at the door | Price, weight, tolerance, deadlines, route, reviewers, item fingerprint, the seal's address, cash or not. **Its hash is the order number** |
| `ReceiveWithAuthorization` (EIP-3009) | Buyer, funder, anyone posting a bond or standing behind a carrier | "Take this much from me." The one-time number says what for. For a buyer it is the order number, so one signature accepts the terms and pays |
| `Tap` | The seal | Order, from, to, moment. Nothing about the contents, because it signs before the box is open |
| `Handover` | Receiver, then giver | Order, from, to, moment, weight, contents (not opened, right, wrong), new seal, cash, fingerprint of a photo |
| `Escalate`, `Vote`, `Cancel` | Holder, reviewer, seller | Ask the panel, decide, call it off |
| `Withdraw`, `Device`, `Revoke` | Owner of a bond, operator and scanner | Take a bond back to its owner, let a scanner sign for a company, stop a lost one |
| `Leave`, `Unstake` | Backer, carrier | Give notice to a pool, take spare stake out |

A receipt is a `Handover` with three signatures: seal, receiver, giver. The contract accepts a person's own key, a registered scanner (`addDevice`), and a wallet contract (ERC-1271). A fingerprint wallet, a pool, and a company wallet that several people control all come in through that last door, so the contract needed no special case for any of them.

## The contract

| Function | Who must have signed | What it does |
|---|---|---|
| `open` | Seller, every carrier, buyer | Takes the price unless it is a cash order, and locks it in each carrier's bond |
| `confirmDelivery` | Seal, buyer, whoever handed it over | Frees the bonds, takes the cash out of the courier's bond, starts the return window, ends any case |
| `advance` | Funder | Pays the seller now. Escrow is not touched |
| `finalize` | Nobody | After the window, pays the seller or the funder |
| `collectReturn` | New seal, carrier, buyer | Refunds the buyer at the door, covers the way back |
| `confirmReturn` | Return seal, seller, carrier | Closes the return |
| `openCase` | Nobody | After a deadline, gives the baton to whoever first had the box |
| `pass` | Three per receipt | Moves the baton along a chain of receipts, and with it the clock |
| `reportWrongContents` | Seal, receiver, giver | Gives the baton to whoever closed the box, and remembers who signed |
| `claimToPanel`, `escalate`, `vote` | Buyer, holder, reviewers | The human path |
| `expire` | Nobody | Time is up, so the holder is responsible |
| `cancel` | Seller | Refunds the buyer, at any time before delivery |
| `addBond`, `withdrawBond` | Owner of the money | A bond goes in with one signature, and comes back only to its owner |
| `account`, `parties` | Reading only | Everyone's record and money, with no server in between |

**Anyone may send any of these.** Authority comes from the signatures inside, never from the sender. The only function that acts for its sender is `depositBond`, which a contract such as a pool uses for its own money.

### Bonds

```text
bond    = everything a carrier has put in
locked  = the sum of the prices of the parcels it may be carrying now
free    = bond - locked      (can be withdrawn at any moment)
```

`open` fails unless every carrier has the full price free. On a return only the carrier who collects needs it. The others are left out, so one empty bond cannot stop a buyer from returning, and a carrier who was left out cannot be handed the baton. Debts are only ever taken from the free part, so one order can never eat the cover of another.

A carrier's bond and record share one storage slot: money, locked money, parcels carried, times found responsible. Keeping a public record therefore costs almost nothing extra.

### Money behind a carrier

```mermaid
flowchart TB
    L["A parcel is lost: ₹20,000"] --> A["1. The carrier's own stake pays first"]
    A --> B["2. Only then the backers, each by their share"]
    R["Rent, every second"] --> S["out of the carrier's own stake, to the backers"]
```

A pool is a small copy of one contract. Its carrier and its rent are written into the copy's own code, so its address follows from those two and proves where it came from. To Baton the pool *is* the carrier: it is on the route, its bond covers the parcels, and the record belongs to it. The carrier signs for it.

- **Shares.** Backers hold shares as ERC-20 tokens. A share is worth its part of what the backers are owed, or of what is there if that is less.
- **The carrier's own stake** is whatever is left after the backers. It has to be at least a tenth of their money. If it gets smaller, nobody new can join and anyone can take the free money off the road, so no new parcel is covered by it.
- **Notice.** A backer who wants to leave waits first and keeps the risk until then. If they do not take the money in time, they have to give notice again.
- **After a loss** that is bigger than the stake, the carrier still owes the backers the difference, and later stakes go there first.

### Choices

- **Terms are not stored.** They go in as data and their hash is the key. That keeps `open` cheap and makes "change one letter" impossible.
- **No upgrade path.** A contract that decides disputes should not have someone who can change the rules during one. A new version is a new address, and orders choose which one they use.
- **EIP-3009 and not approvals.** The buyer signs once, needs no gas, and leaves no open allowance behind. USDC works the same way.
- **Transferable shares, but no transferable parcels.** Money behind a carrier can change hands without anybody's leave. Responsibility for a box cannot, which is why the baton is not an NFT.
- **An L2.** An honest order costs about 30 paise on Base. On the same day it would have cost about ₹18 on Ethereum itself. What we give up is that Base has one sequencer, so real deadlines should be a day or more.

## The seal

```mermaid
flowchart LR
    A["Camera sees<br/>the printed square"] --> B["Picture turned to<br/>a straight view from above"]
    B --> C["256 pairs of spots:<br/>which one is darker?"]
    C --> D["128 stored sums<br/>repair wrong answers"]
    D --> E["The answers and the mark,<br/>hashed, are the key"]
    B --> F["Several pictures:<br/>do the seeds shift?"]
    B --> G["Do the printed lines<br/>still run straight?"]
    E --> H{"Right address?"}
    F --> I{"High enough?"}
    G --> J{"Not cut?"}
```

A camera never sees the same picture twice, so the key cannot simply be a hash of it. When the seller packs the box, the phone chooses 256 pairs of spots, a seed and bare paper close by, and stores which pairs they are, together with 128 sums over the answers. That is the *mark*. It travels with the order and does not give the answers away. Later, another phone reads the same pairs, repairs what the tape or the light got wrong, and gets the same 256 answers, and with them the same key. This is a fuzzy extractor with an LDPC code, the kind of code that Wi-Fi uses.

The key shows *which* seal it is. It is not a secret, because anyone who has seen the seal can make it. So the phone also checks, for its own owner, that the seal is the real thing and whole:

- **Height.** A seed a millimetre above the paper shifts against the printed square when the phone tilts. From several pictures the phone works out how high the seeds stand. In a photo they are flat. Shadows lie on the paper and do not shift, so only the darkest dots count, which are the seeds themselves.
- **Moved seeds.** The phone knows from the repaired answers what each spot should look like, and sees which ones changed. It judges by the 160 clearest pairs, because those look the same in any light.
- **Cuts.** A knife that follows the opening crosses two printed lines. The phone averages all its pictures, finds each line to within a few hundredths of a millimetre, and sees whether it still runs straight.

Two things about the phone itself matter here. Browsers do not say which **lens** a picture was taken with, and the height depends on it. But the square is a square, and when the phone leans over it, a wide lens makes its far side shrink more than a long one does. So the phone works out its own lens while it looks. And in a **blurred** picture, seeds seem to be missing. The edge of the printed line shows how sharp a picture is, so the phone leaves out the blurred ones and tells its owner whether to move away or come closer.

**Over a conveyor belt** the same code works the other way round. The camera hangs still, and the box moves past underneath. So the camera sees the seeds from one side first and from the other side later, and can tell how high they stand. It needs eight good pictures to call a seal whole. If it is not sure, the box runs back once. If it still is not, the box goes to the side, and a person looks at it. Nobody is blamed because of a camera: without a signature, whoever brought the box simply still has it.

Everything runs on the phone in plain TypeScript, without a library and without sending a picture anywhere. `shared/seal/draw.ts` draws seals the way a hand-held phone would photograph them. The tests use it, and so do the stories and the belt on the site, where the same code reads the seals. [`scripts/light`](../scripts/light) makes slower and truer pictures: it follows every ray of light from the lamp through the tape to the seeds and back, on the graphics chip of a Mac. [`scripts/film`](../scripts/film) reads films of real seals.

## The phones

Each phone makes a key the first time it takes a part, or uses a fingerprint or its owner's wallet. It checks every signature it is shown before it signs anything, and refuses to sign for a photo it has not seen. What it tells its owner comes from one function, `todo()` in [`player.ts`](../web/src/phones/player.ts), which has no screens in it. That is how the tests can play a table of separate devices in a few seconds.

**With no internet**, two phones show each other codes. The taker shows what they signed, the giver scans it, signs as well and shows the whole receipt. What both phones already know is left out, and the rest is split into small QR codes shown one after another. A code needs no trust, because it only holds signatures. A service worker keeps the app on the phone, so it opens without a signal. Phones keep trying to reach the contract, and one of them has to manage it before the deadline.

**With a fingerprint**, the phone makes the key and keeps it (WebAuthn, P-256), and the page never sees it. Some phones share it, locked, with their owner's other devices. The wallet is a small contract whose address follows from the key. It answers only one question, whether a signature is good, and leaves the arithmetic to the chain's own P-256 check where there is one. The key travels along with its signature, so another phone can check it alone.

**Languages.** The English sentence is the key to each translation, and the type checker refuses to build if a sentence is missing in Telugu or Hindi. The phone's own voice reads the screen aloud.

## The relay

It is a small Node server. It holds one key. That key has no rights in the contract, and all it does is pay gas.

- **Forwarding.** It accepts Baton and pool actions and play-money minting, checks each with a dry run, and limits how many each visitor can send. The dry runs of all visitors happen at the same time. Only numbering and sending go one after the other, so two transactions never clash. If one gets lost, the relay asks the chain for its next number again.
- **Rooms.** A room is a mailbox. Phones lock what they say with XChaCha20-Poly1305, using a key that is only in the scanned link after the `#`, which browsers never send. The room and the kind of message are bound into the lock, so the relay cannot read, change, relabel or invent a message. Terms and receipts are readable, because the watchtower needs them, and they are protected by their signatures.
- **Watchtower.** When a case opens, it shows the receipts in the room, so a courier whose phone is off is not blamed for silence. It can repeat a receipt. It cannot make one.

Rooms live in memory. If the relay restarts, they are gone, and each phone still has its receipts.

## Reading a case

The case page asks a public node for the order's events, starting from the block it was opened in and stopping at the event that closed it. Public nodes limit how far one search may go, so it takes 2,000 blocks at a time, and drops to 200 if the node insists. The list of carriers and their records comes from one call to the contract. Nothing on those pages comes from our server.
