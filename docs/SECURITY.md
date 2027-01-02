# Security

What each person could try, what stops them, and what is left. The names in the last column are tests you can run.

## Who might cheat

### The seller

| They try to | What stops them | Test |
|---|---|---|
| Ship a brick | If the buyer opens it at the door, the buyer and the courier both sign that it is wrong. The seal was whole, so the seller answers | `test_wrong_item_under_an_intact_seal_is_on_the_seller` |
| Never ship | No receipt leads away from the seller. The buyer is refunded | `test_seller_who_never_ships_refunds_the_buyer` |
| Take a return and say it never came | The seller's own signature closes the return | `test_seller_who_signed_cannot_pretend_the_return_never_came` |
| Refuse a good return | The courier calls the reviewers | `test_courier_is_cleared_when_the_seller_refuses_a_good_return` |
| Take back a box nobody wanted, and keep the money too | The seller's signature shows who has the box. The buyer is refunded when the time is up | `a seller who keeps the box and the money loses the money` |
| Take early payment and empty their bond | Withdrawals stop while an early payment is open | `test_a_seller_cannot_empty_the_bond_behind_an_early_payment` |
| Name a rival courier in fake orders to tie up its bond | Every carrier signs the terms first | `test_nobody_can_tie_up_a_carrier_without_asking` |

### The warehouse and the courier

| They try to | What stops them | Test |
|---|---|---|
| Swap the item | They have to open the seal. The seeds move, the next phone sees it, and nobody signs for the box | `test_courier_swaps_the_item_and_pays_for_it` |
| Print a photo of the seal and stick it on another box | It has the right pattern, but it is flat. The next phone sees that and refuses | `a printed photo of the seal does not get past the buyer` |
| Lose or swap a return | The same, on the way back | `test_warehouse_swaps_a_return_and_pays_the_seller` |
| Keep the buyer's cash | The same amount has already left their bond, in the transaction that recorded the delivery | `test_the_courier_keeps_the_notes_and_the_bond_pays` |
| Sign for less cash than they took | The receipt has to name the exact price, or the contract refuses it | `test_the_receipt_must_name_the_exact_amount` |
| Disappear with a full van | The full price of every box is locked in advance | `test_a_thief_with_a_full_van_pays_for_every_box` |
| Withdraw the bond first | The locked part cannot be withdrawn | `test_a_carrier_cannot_run_off_with_the_bond` |
| Pass the blame to a friend with no money | Only a carrier who signed these terms and has the price locked can take the baton | `test_blame_cannot_be_passed_to_a_stranger_with_no_bond` |
| Keep a box and say that it could not be delivered | Nobody signed to take it back, so the courier still has to answer | `testFuzz_on_the_way_out` |
| Send receipts in circles to gain time | Each receipt must be newer than the last, and each person has one clock for the whole case | `test_two_friendly_carriers_cannot_stall_forever` |
| Show old receipts to use up an honest carrier's turn | They only use up the thief's own time. Showing your newest receipt means you are never asked again | `testFuzz_old_receipts_never_move_the_blame` |
| Steal the item together, and say it was wrong when they opened the box | Only the buyer can report that on the way out, and only the seller on the way back | `test_two_carriers_cannot_blame_the_contents_on_the_seller` |
| Lie about the item together with the buyer, and share it | The reviewers can name the carrier who signed, whose money is still locked | `test_a_courier_and_a_buyer_cannot_lie_together_about_a_cash_order` |
| Sign for a return without looking | They are now responsible for a phone that is not there | `test_courier_who_signs_without_looking_pays_for_the_brick` |
| Sign with a scanner that was stolen | One signature of its company stops it, and the contract refuses everything it signs with a later time | `test_scanner_signs_for_its_operator_until_revoked` |
| Call a scanner stolen, to get out of what it signed | What it signed before that moment still counts | `six parcels leave the warehouse with two scanners, and each loss is paid by whoever signed last` |
| Sign with a scanner of their own in another company's name | A company has to name each scanner, and the scanner has to sign too | `test_scanners_belong_to_one_operator` |

### The buyer

| They try to | What stops them | Test |
|---|---|---|
| Say it never came | Their own signature | `test_buyer_who_signed_cannot_pretend_it_never_came` |
| Return a brick | The courier checks before signing, and the refund needs the courier's signature | `test_return_needs_a_checked_item_and_a_new_seal` |
| Check it at the door and complain later | Checking at the door gives up the later claim | `test_buyer_who_checked_at_the_door_cannot_claim_later` |
| Make a false claim to the panel | It costs ₹500, which goes to the reviewers | `test_panel_rejects_a_false_claim_and_the_seller_is_paid` |
| Refuse a good box, or never be at home | The box goes back with a receipt for every step, so no carrier is blamed. Or the courier calls the reviewers | `test_refused_parcel_goes_back_to_the_seller`, `a courier whose good box is refused can ask the panel` |
| Get a cash refund and a second one from the contract | One receipt pays once. It says whether notes or tokens changed hands | `test_the_courier_refunds_in_cash_and_is_repaid` |

### The people behind a carrier

| They try to | What stops them | Test |
|---|---|---|
| Leave when they hear that a parcel is lost | They have to give notice first, and their money keeps its risk until it is over | `test_nobody_runs_from_a_loss` |
| Keep the door open all the time, just in case | A notice runs out, and then they have to give a new one | `test_the_door_closes_again` |
| Join after a loss, to take a share of what is left | Nobody can join a pool that owes more than it has | `test_nobody_can_buy_into_a_loss` |
| Take money that is covering a parcel | It stays until the parcel has arrived | `test_money_behind_a_parcel_stays` |

A carrier could try to win backers and then hardly risk anything of their own. Their part has to be at least a tenth of what the backers have, or no new parcel is covered (`test_a_thin_stake_takes_the_money_off_the_road`). A fake pool that only looks like ours has the wrong address, and the site shows no others (`test_only_our_own_pools_count`).

### The relay, and strangers

| They try to | What stops them | Test |
|---|---|---|
| Change or forge an action | The contract checks the signatures, not the sender | `test_every_signature_on_a_receipt_is_needed` |
| Join as the seller, or read the photos | Messages are locked with a key that is only in the scanned code | `a dishonest relay cannot read, change or add a message` |
| Drop or hide a receipt | Each phone keeps its own copies and can send them from any wallet | `with the relay gone, any wallet can send the receipts` |
| Fill a room with junk | Every phone checks every message, and the watchtower ignores what does not verify | `junk in a room cannot hide a good receipt or move the baton` |
| Use the relay to send other things | It forwards only signed Baton actions and play money | `forwards only signed Baton actions and test money` |
| Pick up somebody's phone and sign | With a fingerprint key, the phone checks its owner each time | `a thief with the phone but not the finger cannot sign` |
| Show another phone an old or invented code | A code holds only signatures, and the other phone checks each one | `a code that is old, foreign or forged is refused in plain words` |

## One honest person against everybody else

Lists like the ones above only contain what we thought of. So [`Every.t.sol`](../contracts/test/Every.t.sol) looks for the rest. It plays the real contract the way a chess program plays a game.

- **One person is honest** and does what their phone says: the seller, a carrier or the buyer.
- **Everybody else works against them.** They know the key of the seal and sign anything for each other, with any date that could make a difference. They hide receipts, show old ones again, empty their bonds and get their transactions in first.
- **In every situation it tries every move**, and the contract has to refuse the bad ones by itself.

However it ends, the honest person must have what they began with, no fault on their record and no money left locked. On the way, every rupee must belong to somebody, a good receipt is never refused, nobody can drag an order out forever, and nobody is left with an order that cannot end.

<!-- every:start -->
| Carriers on the route | The buyer pays | Times the box goes to or from the honest person, at most | Situations | Moves tried |
|---:|---|---:|---:|---:|
| 1 | In advance | 4 | 3,709 | 92,946 |
| 1 | In cash at the door | 4 | 3,126 | 79,555 |
| 2 | In advance | 3 | 24,136 | 816,981 |
| 2 | In cash at the door | 3 | 27,866 | 931,205 |
| 3 | In advance | 2 | 18,838 | 693,693 |
| 3 | In cash at the door | 2 | 19,602 | 722,870 |
| 4 | In advance | 1 | 13,051 | 551,896 |
| 4 | In cash at the door | 1 | 12,822 | 543,451 |
| **All** | | | **123,150** | **4,432,597** |
<!-- every:end -->

**What it takes for granted.** The honest person's phone notices a broken seal. Their transactions arrive before their time is up. They have the money for the reviewers' fee. Two of the three reviewers answer in time and never blame an honest person. Buyers open the box at the door. It does not look at the risk of the funder or of the people behind a carrier, because taking a risk is what they are paid for.

**What it costs an honest person.** Never the item or its price. In two situations it can cost the reviewers' fee, ₹500 in the demo: a courier is left with a box that nobody takes, or whoever closed the box is accused by two liars. If they are right, the fee comes back from the person who is named, as far as that person has free money here.

**Does the search itself work?** We gave it 14 bad contracts: the one with the hole, and 13 that we damaged by hand. It caught 12. The other two hurt nobody it looks after: one lets a seller take out the bond behind an early payment, which is the funder's risk, and one lets a case open early, which costs an honest person nothing. Other tests catch both.

## Mistakes we found in our own design

We think these are worth reading, because each one looked fine until we attacked it.

1. **The seal signed too late.** At first the seal signed the whole receipt, including what was in the box. But to look inside you have to break the seal first, so that signature came too late. Now it signs only the moment, before the box is opened.
2. **One bond could back any number of parcels.** A courier with ₹20,000 could carry a hundred phones and pay for one. Now the full price of every parcel is locked.
3. **An empty answer bought time.** Showing the contract an empty list of receipts restarted the clock, so a thief could wait forever. Now an answer without a receipt leaves the clock running.
4. **A stranger could block a delivery.** A fake early payment, posted in the room, made the real delivery fail along with it. Now phones check the payment first, and the delivery is recorded even if the payment is not.
5. **The relay could take someone's place.** Phones used to announce who they were in the open. A dishonest relay could have put its own address there. Now those messages are locked.
6. **A limit could trap an honest carrier.** To stop endless loops, a case took ten receipts at most. A box that had gone back and forth a few times leaves more than ten. A courier who lost it could show the ten oldest, and then the contract had no room for the one receipt that cleared the warehouse. Now there is no limit. Each person has one clock for the whole case, as in chess, so a pile of old receipts only costs the thief their own time.
7. **The pattern of the seal proved less than we thought.** It is hard to lay seeds the same way twice, so a matching pattern seemed to prove that the seal is whole. But a photo of the seal has the same pattern and gives the same key. The contract cannot see the difference, and only a phone in front of the box can. So the phone now measures how high the seeds stand, and the person whose money is at risk is the one who looks.
8. **Two people could sign the same lie.** In a cash order, a courier and a buyer could both sign that a good phone was a brick. The buyer had paid nothing, and the reviewers could name only the seller. The search above found this in six moves. Now the contract remembers the carrier who signed, and the reviewers can name them.
9. **In the sun, a real seal looked like a photo.** The phone measures height by how far the dark spots shift when it tilts. Every seed throws a shadow, and a shadow is dark too, but it lies on the paper and stays where it is. In hard light the shadows pulled the height down until the phone took a whole seal for a photo of one. We only saw it when we made pictures in which light behaves as it really does. Now the phone measures only the seeds themselves.
10. **A blurred seal looked like an opened one.** The box on the screen asked people to hold the phone about 12 cm away. Some phone cameras are only sharp from about 20 cm, and in a blurred picture small seeds are missing. And a phone that films with its wide lens measured less than half of the real height. Now the box asks for 20 cm, the phone leaves out blurred pictures and says how to hold it, and it works out its own lens.

## The contracts themselves

- **Re-entry.** Every function that moves money is `nonReentrant`, and the state changes before the money does. `test_reentering_during_a_payment_gets_nothing`
- **A blocked recipient.** If a payment cannot be delivered, it becomes a credit to collect later, so one bad address cannot freeze an order. `test_a_blocked_recipient_cannot_freeze_the_order`
- **Replay.** Signatures are bound to the chain, the contract and the order. Payments use one-time numbers. A vote is bound to one sitting of the panel. `test_one_receipt_never_counts_for_two_orders`
- **Limits.** Windows are at most 90 days and routes at most 4 carriers. A case takes any number of receipts, but it cannot last longer than one answer time for the seller and for each carrier, plus the reviewers' time if they are asked.
- **Money.** After every step of random play across several orders, the contract holds exactly what it owes, every parcel on the road is fully covered, and no buyer has paid for nothing. `invariant_every_rupee_is_accounted_for` and two others. For pools, `testFuzz_nobody_can_take_more_than_their_part`.
- **Fingerprints.** The wallet of a fingerprint can only say whether a signature is good. It cannot call anything. The phone has to have checked its owner by finger, face or screen lock, so a touch alone is not enough. `test_only_this_finger_for_this_message`
- **Do the tests work?** `npm run test:mutants` takes the contracts apart. It drops each condition, moves each limit by one, skips each step and leaves each field out of the signatures, one at a time. That makes 464 broken contracts, and a test fails for every one of them. The first time we did this, more than half of the checks had no test of their own, and a few lines turned out to do nothing. Now every one has a test, and those lines are gone.

## What is left

These are real, and we would rather say so.

- **A lie that two people sign** can only be judged by people. If the reviewers believe it, the honest person loses. If they do not, the liar pays, but only from money that is here. A buyer has none here before a cash delivery.
- **A buyer who opens the box and then signs nothing.** The courier is left with an open box. The seal's signature shows that the box was at the door, and the courier can call the reviewers, but that is a person's judgement and not a proof. A careful courier can ask for a signature on the closed box first.
- **Two dishonest reviewers** can decide a panel case wrongly. They only see cases that no signature can settle.
- **The seal was only measured on pictures that a computer made.** These numbers do not cover real seeds, tape and phones yet. In the pictures the phone noticed every cut that was joined 0.2 mm off, and 70 of 72 seals in which one seed in twenty had moved. If only a few seeds move, or a cut is joined to within a tenth of a millimetre, it can miss that. A copy printed as high as real seeds passes the camera, so the phone asks for a finger as well.
- **A camera over a belt** sees only the seal, and not the whole box. Somebody who cuts the bottom open gets past it, and then the weight on the next receipt is the only trace. It was tested on drawn pictures too: it passed all 96 whole seals and none of 384 others, in which one seed in ten had moved, the cut was 0.4 mm off, or the seal was a photo or belonged to another box. It looks for a shorter time than a person with a phone, so smaller changes can get past it.
- **A stolen scanner can lie about the time.** The contract knows when a scanner was stopped, and not when it signed. A thief could write an earlier time on a receipt, if whoever gives the box away signs the same lie. So a company should stop a lost scanner at once, and compare its receipts with its boxes every evening.
- **Silence.** If a holder, the watchtower and everyone else with a copy all miss the deadline, the holder pays. A receipt signed without internet has to reach the contract in time too. When a return is collected without internet, the buyer has to trust the courier until one of the two phones is online, and the phone says so.
- **Records can be padded.** A carrier can send parcels to themselves, or start again with an empty record. The money behind them is harder to fake, so the site shows both.
- **Backers can lose their money.** A carrier who works with a dishonest seller can lose a parcel on purpose. The carrier's own part goes first, and that is all the protection there is.
- **The funder** takes the risk that a return costs more than the seller's free bond.
- **The network.** Base has one sequencer. If it delays an answer, someone could miss a deadline, so real windows should be a day or more. The demo uses seconds.
- **The website.** Whoever serves a page can serve a different one. People with something to lose should use their own wallet, or run the page themselves.
- **Keys on phones** sit in the browser's storage unless the owner chose a fingerprint. That is fine for a demo and not for a business, which should use fingerprints, registered scanners or a wallet that several people control.
- **Business privacy.** A carrier that keeps one address shows everyone how many parcels it carries and how often it was at fault.
- **The money.** The demo uses a play token. The contract works with any token that takes payment by signature, as USDC does. Which rupee token could be used in India, and under which rules, is an open question we have not answered.
- **No outside audit.** Nobody but us has reviewed this code. It should not hold real money.
