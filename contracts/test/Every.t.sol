// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {console} from "forge-std/console.sol";
import {Base} from "./Base.t.sol";
import {Baton} from "../src/Baton.sol";
import {Terms, Handover, Receipt as Signed, Hashes} from "../src/Types.sol";

/// A wallet that says yes to every signature, even to an empty one.
contract Yes {
    function isValidSignature(bytes32, bytes calldata) external pure returns (bytes4) {
        return 0x1626ba7e;
    }
}

/// One honest person against everybody else.
///
/// The computer plays every possible dispute on the real contract. One person does what their phone
/// advises. All the others work together against them, whoever they are. They know the key of the
/// seal. They sign anything for each other, with any date. They hide what does not suit them, take
/// out every rupee they can, and get their transactions in first. In every position they try every
/// move, and the contract has to refuse the bad ones by itself.
///
/// However it ends, the honest person must have at least what they began with. The phone that is
/// being sold counts as its price while they hold it. The most they may lose is the reviewers' fee,
/// if they had to call them and the liar has no money here to pay it back.
///
/// On the way, every rupee in the contract must belong to somebody, a good receipt is never refused,
/// nobody can drag an order out for ever, and time, the reviewers and calls that anyone can make are
/// always enough to end it.
///
/// Some things are taken for granted. The honest person's phone notices a broken seal, gets its
/// transactions in before their time is up, and they have the money for the reviewers' fee. Two of the
/// three reviewers answer in time and never blame an honest person.
abstract contract Every is Base {
    enum Box { None, Phone, Brick }

    // Everything that is not on the chain. It goes back with every revert, like the chain does.
    Box has; // what the honest person holds
    bool theirs; // the others have the phone
    int256 notes; // banknotes in the honest person's pocket
    uint256 left; // how many more times a box may go to or from the honest person
    uint256 fees; // what they paid to call the reviewers, and nobody could pay back
    uint256 waits; // how often everybody waited for a deadline
    Signed[] papers; // receipts with their signature that can still count, oldest first
    Signed[] old; // the others, which the contract must always refuse

    Terms t;
    bytes32 id;
    address me;
    bool cash;
    int256 start;
    address[] people; // the seller, the carriers, the buyer
    string[] called; // what to call them
    mapping(address => uint256) keys;

    /// The kinds of moves. The first eight need a box or a receipt.
    enum Move {
        Give, Take, Show, Pass, Arrive, Return, Close, Accuse, // the last five are receipts they make up
        PayEarly, PayOut, OpenCase, Expire, Cancel, Claim, Ask, Empty, Wait, Judge
    }

    // How a box changes hands. The first three are what the receiver signs about the inside.
    uint256 constant REFUND = 3; // a return, with the money given back in banknotes
    uint256 constant PHONE = 0;
    uint256 constant BRICK = 1;
    uint256 constant STEP = 10; // seconds between two things that happen to a box

    /// What a move led to, with everything after it.
    struct Found {
        uint256 positions;
        uint256 moves;
        uint256 endings;
        uint256 paidFee; // endings where the honest person lost the reviewers' fee
        string wrong; // empty if the honest person is safe
        string story; // the moves that led to what is wrong
    }

    function _run(uint256 hops, uint256 honest, bool cash_, uint256 handovers) internal {
        t = _terms(hops);
        (cash, t.cash) = (cash_, cash_);
        string[4] memory names = ["warehouse", "courier", "hub", "last mile"];
        _person(seller.addr, seller.privateKey, "seller");
        for (uint256 i; i < hops; ++i) _person(carriers[i].addr, carriers[i].privateKey, names[i]);
        _person(buyer.addr, buyer.privateKey, "buyer");
        me = people[honest];
        for (uint256 i; i < people.length; ++i) if (people[i] != me) vm.etch(people[i], type(Yes).runtimeCode);
        for (uint256 i; i < 3; ++i) vm.etch(judges[i].addr, type(Yes).runtimeCode);
        vm.etch(funder.addr, type(Yes).runtimeCode);
        (has, theirs) = me == t.seller ? (Box.Phone, false) : (Box.None, true);
        if (me == t.buyer) notes = int256(uint256(PRICE)); // enough to pay at the door
        left = handovers;

        start = _wealth();
        id = current = baton.orderId(t);
        bytes memory yes = me != t.buyer ? bytes("") : cash ? _sig(buyer, id) : _pay(buyer, PRICE, id);
        bytes[] memory carriersSign = new bytes[](hops);
        if (_isCarrier(me)) carriersSign[honest - 1] = _sig(carriers[honest - 1], id);
        baton.open(t, me == t.seller ? _sig(seller, id) : bytes(""), carriersSign, type(uint256).max, yes);

        Found memory f;
        f.positions = 1;
        Baton.Order memory o = baton.getOrder(id);
        _new(address(uint160(uint256(_key(o)))));
        _search(o, f);
        if (bytes(f.wrong).length != 0) {
            console.log(string.concat(f.story, "against the honest ", called[honest]));
            revert(f.wrong);
        }
        // `scripts/every.ts` reads this line.
        string memory which = string.concat("every ", vm.toString(hops), cash ? " cash " : " paid ", called[honest], " ", vm.toString(handovers));
        string memory much = string.concat(" ", vm.toString(f.positions), " ", vm.toString(f.moves), " ", vm.toString(f.endings), " ", vm.toString(f.paidFee));
        console.log(string.concat(which, much));
    }

    function _person(address who, uint256 key, string memory name) private {
        people.push(who);
        called.push(name);
        keys[who] = key;
    }

    // ───────────────────────────── The search ─────────────────────────────

    /// Plays one move and then everything that can follow it. It always ends with a revert, so the chain
    /// takes it all back, as it does with any transaction that fails.
    function play(uint256 move) external {
        vm.warp(clock); // the time is the one thing that a revert does not bring back
        Found memory f;
        f.wrong = _do(move);
        Baton.Order memory o = baton.getOrder(id);
        _forget(o);
        bool closed = o.state == Baton.State.Closed;
        if (bytes(f.wrong).length == 0) f.wrong = _settled(o);
        if (bytes(f.wrong).length == 0 && closed) f.wrong = _ending(o, f);
        if (bytes(f.wrong).length == 0) {
            address page = address(uint160(uint256(_key(o))));
            bool fresh;
            (fresh, f.wrong) = _new(page);
            if (fresh) {
                ++f.positions;
                if (closed) ++f.endings;
                else _search(o, f);
                _note(page, false);
            }
        }
        bytes memory all = abi.encode(f);
        assembly ("memory-safe") { revert(add(all, 32), mload(all)) }
    }

    /// Tries every move from here, one after the other.
    function _search(Baton.Order memory o, Found memory f) private {
        uint256[] memory list = _moves(o);
        bool ends;
        f.moves += list.length;
        for (uint256 i; i < list.length; ++i) {
            (bool stays, bytes memory all) = address(this).call(abi.encodeCall(this.play, (list[i])));
            assert(!stays);
            if (all.length == 0) continue; // the contract refused it
            Found memory g = abi.decode(all, (Found));
            f.positions += g.positions;
            f.moves += g.moves;
            f.endings += g.endings;
            f.paidFee += g.paidFee;
            if (bytes(g.wrong).length != 0) {
                (f.wrong, f.story) = (g.wrong, string.concat(_line(list[i]), g.story));
                return;
            }
            // Time, the reviewers and calls that anyone can make must be enough to end it. Nobody can be left
            // waiting for the help of a cheat.
            Move what = Move(list[i] & 255);
            ends = ends || what == Move.PayOut || what == Move.OpenCase || what == Move.Expire || what == Move.Wait || what == Move.Judge;
        }
        if (!ends) f.wrong = "nobody can end this order";
    }

    /// Whether a position is new, or was only seen when the box could change hands fewer times from there on.
    /// If they come back to a position they are still busy with, and time went by, they could do that for ever.
    function _new(address page) private returns (bool fresh, string memory wrong) {
        bytes memory note = bytes(vm.getLabel(page));
        if (note.length == 3 && uint8(note[0]) > left) {
            bool round = note[1] == "+" && uint8(note[0]) == left + 1 && uint8(note[2]) < waits + 1;
            return (false, round ? "the others can drag this out for ever" : "");
        }
        _note(page, true);
        return (true, "");
    }

    /// A revert takes back everything except the names that a test gives to addresses, so that is where the
    /// search keeps its notes.
    function _note(address page, bool busy) private {
        vm.label(page, string(abi.encodePacked(uint8(left + 1), busy ? "+" : "-", uint8(waits + 1))));
    }

    /// Two positions are the same if nothing that anyone can still do depends on the difference.
    function _key(Baton.Order memory o) private view returns (bytes32) {
        // Whether time is up, whether a return window was ever set, and whether something can be newer than the last
        // receipt. The exact times say nothing more, and neither do the clocks, because an honest phone answers at once.
        uint256 times = (clock > _deadline(o) ? 1 : 0) | (o.until == 0 ? 0 : 2) | (clock == o.lastAt ? 4 : 0);
        bytes32 rest = keccak256(abi.encode(times, o.stage == Baton.Stage.None ? address(0) : o.holder));
        for (uint256 i; i < people.length; ++i) rest = keccak256(abi.encode(rest, _purse(people[i])));
        for (uint256 i; i < papers.length; ++i) {
            Handover memory h = papers[i].h;
            rest = keccak256(abi.encode(rest, h.from, h.to, h.contents, h.newSeal, h.cash));
        }
        rest = keccak256(abi.encode(rest, o.state, o.stage, o.flags, o.covered, o.witness, o.carrier, o.returnSeal, o.funder, o.owed));
        return keccak256(abi.encode(rest, has, theirs, fees, start - _wealth()));
    }

    /// The honest person's whole account, and for the others what they could still lose or take out.
    function _purse(address who) private view returns (uint256) {
        Baton.Account memory a = baton.account(who);
        if (who == me) return uint256(keccak256(abi.encode(a)));
        uint256 free = a.bond - a.locked;
        return free > PRICE + 4 * FEE ? PRICE + 4 * FEE : free;
    }

    function _wealth() private view returns (int256) {
        uint256 money = token.balanceOf(me) + baton.account(me).bond + baton.credit(me);
        return int256(money) + notes + (has == Box.Phone ? int256(uint256(PRICE)) : int256(0));
    }

    /// Every rupee in the contract belongs to somebody.
    function _settled(Baton.Order memory o) private view returns (string memory) {
        uint256 sum = o.stage == Baton.Stage.Panel ? FEE : 0;
        if (o.state == Baton.State.Delivered || (o.state == Baton.State.Open && !cash)) sum += PRICE;
        for (uint256 i; i < 4; ++i) sum += baton.account(carriers[i].addr).bond;
        sum += baton.account(seller.addr).bond;
        return token.balanceOf(address(baton)) == sum ? "" : "the sums do not add up";
    }

    function _ending(Baton.Order memory o, Found memory f) private view returns (string memory) {
        int256 lost = start - _wealth();
        // Being paid early costs what the seller offered for it. A return gives it back.
        if (me == t.seller && o.funder != address(0)) lost -= int256(PRICE - baton.advanceAmount(t));
        if (lost > int256(fees)) return string.concat("an honest person lost ", vm.toString(lost / 1e6));
        Baton.Account memory a = baton.account(me);
        if (a.faults != 0) return "an honest person was blamed";
        if (a.locked != 0) return "money is still locked";
        if (lost > 0) ++f.paidFee;
        return "";
    }

    /// One move in words, for the story behind something that is wrong.
    function _line(uint256 move) private view returns (string memory) {
        string[18] memory names = [
            "gives the honest person a box, how", "takes the box, signing", "a receipt is used, number and place", "passes to",
            "delivers to the buyer", "collects a return", "brings it back", "accuses", "the seller is paid early", "the contract pays out",
            "a case opens", "time is up", "the seller cancels", "the buyer asks the reviewers", "the holder asks the reviewers",
            "they empty their bonds", "the others do nothing", "is named by the reviewers"
        ];
        (Move what, uint256 who, uint256 which, uint256 how) = _read(move);
        string memory name = what < Move.PayEarly || what == Move.Judge ? string.concat(called[who], " ") : "";
        return string.concat(name, names[uint256(what)], " ", vm.toString(which), ", ", vm.toString(how), "\n");
    }

    function _index(address who) private view returns (uint256 i) {
        while (people[i] != who) ++i;
    }

    // ───────────────────────────── Every move there is ─────────────────────────────

    function _pack(Move what, uint256 who, uint256 which, uint256 how) private pure returns (uint256) {
        return uint256(what) | who << 8 | which << 16 | how << 24;
    }

    function _read(uint256 move) private pure returns (Move what, uint256 who, uint256 which, uint256 how) {
        return (Move(move & 255), (move >> 8) & 255, (move >> 16) & 255, move >> 24);
    }

    /// Everything they can try now. Whether it works is up to the contract.
    function _moves(Baton.Order memory o) private view returns (uint256[] memory list) {
        list = new uint256[](400);
        uint256 n;
        bool panel = o.stage == Baton.Stage.Panel;
        for (uint256 p; p < people.length; ++p) {
            address who = people[p];
            if (who == me) continue;
            list[n++] = _pack(Move.Judge, p, 0, 0);
            if (left != 0 && !panel) {
                for (uint256 how; how < 4; ++how) {
                    if (_accepts(o, who, how)) list[n++] = _pack(Move.Give, p, 0, how);
                    if (_lets(o, who, how)) list[n++] = _pack(Move.Take, p, 0, how);
                }
            }
            // Receipts they make up. The contract only asks which one is newer, so these are all the dates that
            // differ: now, at once after the last one, and at the same moment as each receipt of the honest person.
            for (uint256 date; date < papers.length + 2; ++date) {
                if (o.holder != me && o.holder != who) list[n++] = _pack(Move.Pass, p, date, 0);
                if (_accuser(o) != me) list[n++] = _pack(Move.Accuse, p, date, 0);
            }
            // The date of these three changes nothing for the honest person, and the oldest leaves the others most time.
            if (me != t.buyer) {
                list[n++] = _pack(Move.Arrive, p, 1, Hashes.NOT_OPENED);
                list[n++] = _pack(Move.Arrive, p, 1, Hashes.MATCH);
                list[n++] = _pack(Move.Return, p, 1, Hashes.MATCH);
                list[n++] = _pack(Move.Return, p, 1, REFUND);
            }
            if (me != t.seller) list[n++] = _pack(Move.Close, p, 1, 0);
        }
        // They try every receipt that was ever signed, in every place where the contract takes one.
        for (uint256 i; i < papers.length + old.length; ++i) {
            for (uint256 place; place < 5; ++place) list[n++] = _pack(Move.Show, 0, i, place);
        }
        for (uint256 what = uint256(Move.PayEarly); what <= uint256(Move.Expire); ++what) list[n++] = what;
        if (me != t.seller) list[n++] = uint256(Move.Cancel);
        if (me != t.buyer) list[n++] = uint256(Move.Claim);
        if (o.holder != me) list[n++] = uint256(Move.Ask);
        // Free money matters only when a return is about to be covered, or when reviewers name somebody.
        if ((o.state == Baton.State.Delivered || panel) && _loose()) list[n++] = uint256(Move.Empty);
        if (_canWait(o)) list[n++] = uint256(Move.Wait);
        assembly ("memory-safe") { mstore(list, n) }
    }

    /// Who opens the box at the end of the way, and could say that the wrong item is in it.
    function _accuser(Baton.Order memory o) private view returns (address) {
        return o.state == Baton.State.Returning ? t.seller : t.buyer;
    }

    /// Where a receipt goes: to `confirmDelivery`, `collectReturn`, `confirmReturn` or `reportWrongContents`.
    function _place(Baton.Order memory o, Handover memory h) private pure returns (uint256) {
        if (h.newSeal != address(0)) return 2;
        return h.contents == Hashes.WRONG ? 4 : o.state == Baton.State.Open ? 1 : 3;
    }

    function _date(Baton.Order memory o, uint256 i) private view returns (uint256) {
        return i == 0 ? clock : i == 1 ? uint256(o.lastAt) + 1 : papers[i - 2].h.at;
    }

    /// Whether the honest person's phone lets them sign for this box.
    function _accepts(Baton.Order memory o, address from, uint256 how) private view returns (bool) {
        if (has != Box.None || (how != BRICK && !theirs) || how == 2) return false;
        if (o.state == Baton.State.Delivered) {
            // The buyer returns it. A carrier opens the box at the door, checks it and closes it with a new seal. A brick
            // is refused, and so is a job without the money for it.
            Baton.Account memory a = baton.account(me);
            return _isCarrier(me) && from == t.buyer && how != BRICK && o.stage == Baton.Stage.None
                && clock + STEP <= o.until && a.bond - a.locked >= PRICE + FEE;
        }
        bool back = o.state == Baton.State.Returning;
        if (how == REFUND || from == t.buyer || (back && (me == t.buyer || from == t.seller))) return false;
        if (me == t.buyer && from == t.seller && cash) return false;
        if (how != BRICK) return true;
        // Only whoever closed the box can have put a brick under a whole seal. Buyers and sellers look inside,
        // and then both people sign that it was wrong. The contract needs that only once.
        if (me == (back ? o.carrier : t.seller)) return false;
        return _isCarrier(me) || (_isCarrier(from) && !_accused(o));
    }

    /// Whether the honest person's phone lets them hand the box to this person, who signs for it.
    function _lets(Baton.Order memory o, address to, uint256 how) private view returns (bool) {
        if (has == Box.None) return false;
        if (o.state == Baton.State.Delivered) {
            return me == t.buyer && _isCarrier(to) && (how == Hashes.MATCH || how == REFUND) && o.stage == Baton.Stage.None
                && clock + STEP <= o.until;
        }
        if (how == REFUND || me == t.buyer) return false;
        bool back = o.state == Baton.State.Returning;
        if (back && me == t.seller) return false; // it is home
        // On the way back a carrier may have no money behind them. The phone does not hand them the box.
        if (_isCarrier(to)) return how == Hashes.NOT_OPENED && (!back || _covered(o, to));
        if (to == t.buyer && (back || me == t.seller)) return false;
        if (to == t.seller && !back) return how == Hashes.NOT_OPENED; // nobody took it, so it goes home
        // They may look inside. An honest person signs only what is true.
        return how == Hashes.WRONG ? has == Box.Brick && !_accused(o) : how == Hashes.NOT_OPENED || has == Box.Phone;
    }

    function _canWait(Baton.Order memory o) private view returns (bool) {
        // If the honest person called the reviewers, two of them agree in time.
        if (o.stage == Baton.Stage.Panel && _iAsked(o)) return false;
        return clock <= _deadline(o) || papers.length != 0;
    }

    function _deadline(Baton.Order memory o) private view returns (uint256) {
        return o.stage != Baton.Stage.None ? o.respondBy : o.state == Baton.State.Open ? t.deliverBy : o.until;
    }

    function _iAsked(Baton.Order memory o) private view returns (bool) {
        return o.flags & 8 != 0 ? o.holder == me : t.buyer == me;
    }

    function _accused(Baton.Order memory o) private pure returns (bool) {
        return o.flags & 4 != 0;
    }

    function _isCarrier(address who) private view returns (bool) {
        return who != t.seller && who != t.buyer;
    }

    function _covered(Baton.Order memory o, address who) private view returns (bool) {
        return (uint256(o.covered) >> (_index(who) - 1)) & 1 != 0;
    }

    // ───────────────────────────── Making a move ─────────────────────────────

    /// Makes one move. If the contract refuses it, this call ends here and says nothing.
    function _do(uint256 move) private returns (string memory wrong) {
        (Move what, uint256 who, uint256 which, uint256 how) = _read(move);
        bool possible;
        if (what == Move.Empty) {
            possible = _empty();
        } else if (what == Move.Show) {
            possible = _send(how, which < papers.length ? papers[which] : old[which - papers.length]);
        } else if (what >= Move.PayEarly && what != Move.Wait && what != Move.Judge) {
            possible = _call(what);
        } else {
            Baton.Order memory o = baton.getOrder(id);
            if (what == Move.Give) possible = _give(o, people[who], how);
            else if (what == Move.Take) possible = _take(o, people[who], how);
            else if (what == Move.Wait) (possible, wrong) = _wait(o);
            else if (what == Move.Judge) possible = _judge(o, people[who]);
            else possible = _invent(o, what, people[who], _date(o, which), how);
        }
        if (!possible) assembly ("memory-safe") { revert(0, 0) }
    }

    /// The box changes hands and both people sign. The honest person's phone sends the receipt later, so the
    /// others can still do something before that.
    function _give(Baton.Order memory o, address from, uint256 how) private returns (bool) {
        (bool back, bool collect) = (o.state == Baton.State.Returning, o.state == Baton.State.Delivered);
        _skip(STEP);
        --left;
        bool looks = collect || !_isCarrier(me);
        if (how == BRICK && looks) {
            papers.push(_pen(from, me, clock, Hashes.WRONG, address(0), 0, back));
            return true; // nobody wants the brick
        }
        uint96 paid = how == REFUND || (me == t.buyer && cash) ? PRICE : 0;
        Signed memory r = _pen(from, me, clock, looks ? Hashes.MATCH : Hashes.NOT_OPENED, collect ? newSeal.addr : address(0), paid, back || collect);
        // A carrier takes a return, and gives banknotes for it, only when the contract has the receipt. Otherwise
        // the buyer could return it a second time to somebody else.
        if (collect && !_send(2, r)) return false;
        papers.push(r);
        has = how == BRICK ? Box.Brick : Box.Phone;
        if (has == Box.Phone) theirs = false;
        notes -= int256(uint256(paid));
        return true;
    }

    function _take(Baton.Order memory o, address to, uint256 how) private returns (bool) {
        (bool back, bool collect) = (o.state == Baton.State.Returning, o.state == Baton.State.Delivered);
        _skip(STEP);
        --left;
        bool wrong = how == Hashes.WRONG;
        uint96 paid = how == REFUND || (to == t.buyer && cash && !wrong) ? PRICE : 0;
        Signed memory r = _pen(me, to, clock, collect ? Hashes.MATCH : uint8(how), collect ? newSeal.addr : address(0), paid, back || collect);
        // A buyer lets go of a return only when the refund is there.
        if (collect && !_send(2, r)) return false;
        papers.push(r);
        notes += int256(uint256(paid));
        if (has == Box.Phone) theirs = true;
        has = Box.None;
        return true;
    }

    /// A receipt about something that never happened. All who sign it are in it together.
    function _invent(Baton.Order memory o, Move what, address who, uint256 at, uint256 how) private returns (bool) {
        bool back = o.state == Baton.State.Returning;
        address end = back ? t.seller : t.buyer;
        if (what == Move.Pass) return _send(0, _pen(o.holder, who, at, 0, address(0), 0, back));
        if (what == Move.Arrive) return _send(1, _pen(who, end, at, uint8(how), address(0), cash ? PRICE : 0, false));
        if (what == Move.Close) return _send(3, _pen(who, end, at, 0, address(0), 0, true));
        if (what == Move.Accuse) return _send(4, _pen(who, end, at, Hashes.WRONG, address(0), 0, back));
        return _send(2, _pen(t.buyer, who, at, Hashes.MATCH, newSeal.addr, how == REFUND ? PRICE : 0, true));
    }

    function _send(uint256 place, Signed memory r) private returns (bool) {
        if (place == 0) try baton.pass(t, _one(r)) { return true; } catch { return false; }
        if (place == 1) try baton.confirmDelivery(t, r) { return true; } catch { return false; }
        if (place == 2) try baton.collectReturn(t, r) { return true; } catch { return false; }
        if (place == 3) try baton.confirmReturn(t, r) { return true; } catch { return false; }
        try baton.reportWrongContents(t, r) { return true; } catch { return false; }
    }

    function _call(Move what) private returns (bool) {
        uint256 ever = type(uint256).max;
        if (what == Move.PayEarly) try baton.advance(t, funder.addr, ever, "") { return true; } catch { return false; }
        if (what == Move.PayOut) try baton.finalize(t) { return true; } catch { return false; }
        if (what == Move.OpenCase) try baton.openCase(t) { return true; } catch { return false; }
        if (what == Move.Expire) try baton.expire(t) { return true; } catch { return false; }
        if (what == Move.Cancel) try baton.cancel(t, "") { return true; } catch { return false; }
        if (what == Move.Claim) try baton.claimToPanel(t, "why", ever, "") { return true; } catch { return false; }
        try baton.escalate(t, "why", "") { return true; } catch { return false; }
    }

    /// Two reviewers name the same person. Which two makes no difference. If the honest person called them, that
    /// person pays the fee back, as far as they have free money here.
    function _judge(Baton.Order memory o, address who) private returns (bool) {
        Baton.Account memory a = baton.account(who);
        uint256 free = a.bond - a.locked;
        try baton.vote(t, 0, who, "") {} catch { return false; }
        baton.vote(t, 1, who, "");
        if (_iAsked(o)) fees -= free < FEE ? free : FEE;
        return true;
    }

    function _loose() private view returns (bool) {
        for (uint256 i; i < people.length; ++i) if (people[i] != me && _purse(people[i]) != 0 && baton.funded(people[i]) == 0) return true;
        return false;
    }

    /// The others take everything out of their bonds that the contract lets go of.
    function _empty() private returns (bool) {
        for (uint256 i; i < people.length; ++i) {
            Baton.Account memory a = baton.account(people[i]);
            if (people[i] != me && a.bond != a.locked && baton.funded(people[i]) == 0) baton.withdrawBond(people[i], a.bond - a.locked, "");
        }
        return true;
    }

    /// The others do nothing for a while, so now the honest person's phone gets its transactions in. If the
    /// contract asks them who has the box, it shows the newest receipt that passes it on, or a seller who has the
    /// phone gives the money back. It also sends what the contract has not seen yet. If there is nothing to send,
    /// time goes by until the next deadline, and somebody who was asked and has no receipt calls the reviewers.
    function _wait(Baton.Order memory o) private returns (bool possible, string memory wrong) {
        bool asked = o.stage == Baton.Stage.Baton && o.holder == me;
        address last = o.state == Baton.State.Open ? t.buyer : t.seller;
        for (uint256 i = papers.length; i != 0; --i) {
            Handover memory h = papers[i - 1].h;
            if (asked && h.from == me && h.to != last && h.contents != Hashes.WRONG && h.newSeal == address(0)) {
                return (true, _send(0, papers[i - 1]) ? "" : "a good receipt was refused");
            }
            if ((h.newSeal != address(0) || h.to == last) && _send(_place(o, h), papers[i - 1])) return (true, "");
        }
        if (asked && me == t.seller && has == Box.Phone) {
            baton.cancel(t, _write(me, _digest(keccak256(abi.encode(Hashes.CANCEL, id)))));
            return (true, "");
        }
        if (clock > _deadline(o)) return (false, "");
        if (!asked) {
            _skip(_deadline(o) - clock + 1);
            ++waits;
            return (true, "");
        }
        // Only two people can need the reviewers: somebody who has the box and cannot get rid of it, and somebody
        // who closed the box, when two others signed that the wrong item was in it.
        if (has == Box.None && !_accused(o)) return (true, "an honest person has no receipt to show");
        _skip(o.respondBy - clock);
        ++waits;
        baton.escalate(t, "why", _write(me, _digest(keccak256(abi.encode(Hashes.ESCALATE, id, me, bytes32("why"))))));
        fees += FEE;
        return (true, "");
    }

    /// Receipts that are older than the last one the contract took can never count again. Neither can those
    /// with the first seal when the box has a new one.
    function _forget(Baton.Order memory o) private {
        uint256 kept;
        for (uint256 i; i < papers.length; ++i) {
            Handover memory h = papers[i].h;
            if (h.at <= o.lastAt || (o.state == Baton.State.Delivered && h.newSeal == address(0))) {
                old.push(papers[i]);
            } else {
                if (kept != i) papers[kept] = papers[i];
                ++kept;
            }
        }
        while (papers.length > kept) papers.pop();
    }

    // ───────────────────────────── Signing ─────────────────────────────

    function _pen(address from, address to, uint256 at, uint8 contents, address fresh, uint96 paid, bool newOne)
        private
        returns (Signed memory x)
    {
        Handover memory h = Handover(id, from, to, uint40(at), GRAMS, contents, fresh, paid, keccak256("photos"));
        bytes32 d = baton.handoverDigest(h);
        uint256 box = newOne ? newSeal.privateKey : seal.privateKey;
        return Signed(h, _ink(box, baton.tapDigest(h)), _write(from, d), _write(to, d));
    }

    /// Only the honest person has to sign for real. The wallets of the others say yes to anything.
    function _write(address who, bytes32 digest) private returns (bytes memory) {
        return who == me ? _ink(keys[who], digest) : bytes("");
    }

    /// Signing is slow, and the same signatures come up again and again. The search keeps them with its notes.
    function _ink(uint256 key, bytes32 digest) private returns (bytes memory) {
        address page = address(uint160(uint256(keccak256(abi.encode(key, digest)))));
        string memory note = vm.getLabel(page);
        if (bytes(note).length == 132) return vm.parseBytes(note);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        bytes memory signature = abi.encodePacked(r, s, v);
        vm.label(page, vm.toString(signature));
        return signature;
    }
}

/// Everybody has a turn at being the honest one: the seller, a carrier, and the buyer. The place of a carrier on
/// the route makes no difference to the contract. With two carriers both places are here, and they give the same counts.
///
/// The longer the route, the fewer times a box goes to or from the honest person. `npm run every` adds one more to
/// each route, takes the longest route there is as well, and writes down how much was tried.
contract EveryTest is Every {
    function _play(uint256 hops, uint256 honest, bool cash_) private {
        uint256 handovers = 4 - hops + vm.envOr("EVERY", uint256(0));
        if (handovers != 0) _run(hops, honest, cash_, handovers);
    }

    function test_1_seller_paid() public { _play(1, 0, false); }
    function test_1_seller_cash() public { _play(1, 0, true); }
    function test_1_carrier_paid() public { _play(1, 1, false); }
    function test_1_carrier_cash() public { _play(1, 1, true); }
    function test_1_buyer_paid() public { _play(1, 2, false); }
    function test_1_buyer_cash() public { _play(1, 2, true); }

    function test_2_seller_paid() public { _play(2, 0, false); }
    function test_2_seller_cash() public { _play(2, 0, true); }
    function test_2_first_paid() public { _play(2, 1, false); }
    function test_2_first_cash() public { _play(2, 1, true); }
    function test_2_second_paid() public { _play(2, 2, false); }
    function test_2_second_cash() public { _play(2, 2, true); }
    function test_2_buyer_paid() public { _play(2, 3, false); }
    function test_2_buyer_cash() public { _play(2, 3, true); }

    function test_3_seller_paid() public { _play(3, 0, false); }
    function test_3_seller_cash() public { _play(3, 0, true); }
    function test_3_carrier_paid() public { _play(3, 2, false); }
    function test_3_carrier_cash() public { _play(3, 2, true); }
    function test_3_buyer_paid() public { _play(3, 4, false); }
    function test_3_buyer_cash() public { _play(3, 4, true); }

    function test_4_seller_paid() public { _play(4, 0, false); }
    function test_4_seller_cash() public { _play(4, 0, true); }
    function test_4_carrier_paid() public { _play(4, 3, false); }
    function test_4_carrier_cash() public { _play(4, 3, true); }
    function test_4_buyer_paid() public { _play(4, 5, false); }
    function test_4_buyer_cash() public { _play(4, 5, true); }
}
