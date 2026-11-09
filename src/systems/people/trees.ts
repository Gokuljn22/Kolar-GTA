import {
  action,
  branch,
  guard,
  repeat,
  selector,
  sequence,
  type BtNode,
} from '../../core/behaviorTree';
import type { BehaviorCfg } from '../../core/rolesTypes';
import type { BtCtx } from './agent';
import {
  bowler,
  chaseGame,
  claim,
  gatherAt,
  gestures,
  goTo,
  release,
  runAway,
  vanish,
  wait,
  wander,
  type Dest,
} from './actions';

type Tree = BtNode<BtCtx>;

/** Where a commute ends: the person's own home or office on the sidewalk. */
const commuteDest = (c: BtCtx): Dest => {
  const p = c.a.commuteTo === 'home' ? c.w.homePoint(c.a) : c.w.officePoint(c.a);
  return { x: p.x, z: p.z, facing: null };
};

/** A random spot on the lawn for kids to run to. */
const parkSpot = (c: BtCtx): Dest | null => {
  const spots = c.w.pois.of('park');
  const s = spots[Math.floor(c.w.rng() * spots.length) % spots.length];
  c.a.bb.poi = null;
  return s ? { x: s.x, z: s.z, facing: null } : null;
};

/** What a child does in the park: gully cricket (first four), a chase (pairs) or running about. */
function playTree(b: BehaviorCfg): Tree {
  const cricket = sequence(
    goTo(
      claim(
        'pitch',
        (a) => a.bb.cricketSlot,
        () => 0,
      ),
      b.kidRun,
    ),
    branch<BtCtx>(
      (c) => String(c.a.bb.cricketSlot),
      {
        '0': gestures(['idle', 'wave', 'idle']),
        '1': bowler(),
        '2': gestures(['idle', 'idle', 'wave']),
        '3': gestures(['idle', 'wave', 'idle']),
      },
      gestures(['idle']),
    ),
  );
  const chase = chaseGame();
  const run = repeat(sequence(goTo(parkSpot, b.kidRun), wait(b.playStay, 'wave')));
  return selector(
    guard<BtCtx>((c) => c.a.bb.cricketSlot >= 0, cricket),
    guard<BtCtx>((c) => c.a.bb.partner !== null, chase),
    run,
  );
}

/** One behaviour tree per person: reactions first (run, gather), then the activity their schedule asks for. */
export function buildTree(b: BehaviorCfg): Tree {
  const flee = guard<BtCtx>((c) => c.a.state === 'flee', runAway());
  const gather = guard<BtCtx>((c) => c.a.state === 'gather', gatherAt());

  const routine = branch<BtCtx>(
    (c) => c.a.activity,
    {
      commute: sequence(goTo(commuteDest), vanish()),
      loop: repeat(wander(b.loopWander)),
      bench: repeat(
        sequence(goTo(claim('bench')), wait(b.benchSit, 'sit'), release(), wander(b.idleWander)),
      ),
      temple: sequence(
        goTo(claim('temple')),
        wait(b.templeStay, 'idle'),
        release(),
        repeat(wander(b.loopWander)),
      ),
      play: playTree(b),
      shop: repeat(sequence(goTo(claim('stallCustomer')), wait(b.shopStay, 'talk'), release())),
      chat: sequence(
        goTo(
          claim(
            'chai',
            (a) => a.bb.chaiGroup,
            (a) => a.bb.chaiSlot,
          ),
        ),
        gestures(['talk', 'talk', 'wave', 'idle']),
      ),
      jog: repeat(wander(b.jogWander, 1, false)),
      busstop: sequence(
        goTo(claim('busWait')),
        gestures(['idle', 'talk', 'idle'], b.busDwell),
        release(),
        vanish(),
      ),
      vend: sequence(goTo(claim('stallVendor')), gestures(['wave', 'talk', 'idle', 'wave'])),
    },
    action(() => 'success'),
  );
  return selector(flee, gather, routine);
}
