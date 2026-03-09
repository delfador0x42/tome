# Reinforcement Learning

## What's Actually Happening

An agent interacts with an environment. At each step it observes a state, takes an action, receives a reward, and transitions to a new state. The goal: learn a policy (state → action mapping) that maximizes cumulative reward over time. No labeled data --- the agent discovers what works through trial and error.

RL is how you train an agent to navigate a network, optimize an attack sequence, or play a strategy game. The environment is the feedback loop.

## Markov Decision Processes (7.1a, 7.2a)

An MDP formalizes the sequential decision problem with five components:

- **S**: set of states
- **A**: set of actions
- **P(s'|s, a)**: transition probabilities --- probability of reaching state s' from state s after action a
- **R(s, a, s')**: reward function
- **gamma**: discount factor (0 < gamma <= 1) --- how much future rewards are worth now

The Markov property: the future depends only on the current state, not the history of how you got there. If you need history, expand the state to include it.

```python
import numpy as np

# Grid world: 4x4 grid, agent moves up/down/left/right
# Goal state (3,3) gives reward +1. All other transitions give -0.04 (encourages short paths).
# One cell (1,1) is a wall.

class GridWorld:
    def __init__(self, rows=4, cols=4):
        self.rows, self.cols = rows, cols
        self.goal = (3, 3)
        self.walls = {(1, 1)}
        self.actions = [(0,1), (0,-1), (1,0), (-1,0)]  # right, left, down, up
        self.gamma = 0.99

    def states(self):
        return [(r, c) for r in range(self.rows) for c in range(self.cols)
                if (r, c) not in self.walls]

    def step(self, state, action_idx):
        if state == self.goal:
            return state, 0  # terminal

        dr, dc = self.actions[action_idx]
        nr, nc = state[0] + dr, state[1] + dc

        # Stay in place if out of bounds or wall
        if not (0 <= nr < self.rows and 0 <= nc < self.cols) or (nr, nc) in self.walls:
            nr, nc = state

        reward = 1.0 if (nr, nc) == self.goal else -0.04
        return (nr, nc), reward

    def transition_prob(self, state, action_idx):
        """Deterministic transitions for simplicity. P(s'|s,a) = 1."""
        next_state, reward = self.step(state, action_idx)
        return [(next_state, reward, 1.0)]

env = GridWorld()
```

## Dynamic Programming (7.1b, 7.2b)

When you know the full MDP (transition probabilities and rewards), you can compute the optimal policy exactly. No interaction needed --- just computation.

### Value Iteration

Compute the value of each state: V(s) = max_a [sum over s' of P(s'|s,a) * (R + gamma * V(s'))]. Iterate until convergence. Then derive policy: pick the action that maximizes expected value.

```python
def value_iteration(env, theta=1e-6):
    states = env.states()
    V = {s: 0.0 for s in states}

    while True:
        delta = 0
        for s in states:
            if s == env.goal:
                continue
            old_v = V[s]

            # Bellman optimality update
            action_values = []
            for a in range(len(env.actions)):
                total = 0
                for (s_next, r, prob) in env.transition_prob(s, a):
                    total += prob * (r + env.gamma * V.get(s_next, 0))
                action_values.append(total)

            V[s] = max(action_values)
            delta = max(delta, abs(old_v - V[s]))

        if delta < theta:
            break

    # Extract policy
    policy = {}
    for s in states:
        if s == env.goal:
            policy[s] = None
            continue
        best_a, best_v = 0, float('-inf')
        for a in range(len(env.actions)):
            total = 0
            for (s_next, r, prob) in env.transition_prob(s, a):
                total += prob * (r + env.gamma * V.get(s_next, 0))
            if total > best_v:
                best_a, best_v = a, total
        policy[s] = best_a

    return V, policy

V, policy = value_iteration(env)
action_names = ['R', 'L', 'D', 'U']
for r in range(env.rows):
    row = []
    for c in range(env.cols):
        s = (r, c)
        if s in env.walls:
            row.append('###')
        elif s == env.goal:
            row.append(' G ')
        elif s in policy:
            row.append(f' {action_names[policy[s]]} ')
        else:
            row.append(' . ')
    print(''.join(row))
```

Value iteration converges because the Bellman operator is a contraction mapping. Each iteration brings V closer to the true optimal value function. Convergence rate depends on gamma --- closer to 1 means slower convergence but better long-horizon planning.

### Policy Iteration

Alternate between two steps:
1. **Policy evaluation**: compute V^pi(s) for the current policy pi (solve a linear system)
2. **Policy improvement**: greedily improve the policy using the computed values

```python
def policy_iteration(env, theta=1e-6):
    states = env.states()
    n_actions = len(env.actions)

    # Initialize random policy
    policy = {s: np.random.randint(n_actions) for s in states}
    policy[env.goal] = 0

    while True:
        # Policy Evaluation: compute V for current policy
        V = {s: 0.0 for s in states}
        while True:
            delta = 0
            for s in states:
                if s == env.goal:
                    continue
                old_v = V[s]
                a = policy[s]
                V[s] = 0
                for (s_next, r, prob) in env.transition_prob(s, a):
                    V[s] += prob * (r + env.gamma * V.get(s_next, 0))
                delta = max(delta, abs(old_v - V[s]))
            if delta < theta:
                break

        # Policy Improvement: update policy greedily
        stable = True
        for s in states:
            if s == env.goal:
                continue
            old_a = policy[s]
            best_a, best_v = 0, float('-inf')
            for a in range(n_actions):
                total = 0
                for (s_next, r, prob) in env.transition_prob(s, a):
                    total += prob * (r + env.gamma * V.get(s_next, 0))
                if total > best_v:
                    best_a, best_v = a, total
            policy[s] = best_a
            if old_a != best_a:
                stable = False

        if stable:
            break

    return V, policy
```

**Value iteration vs policy iteration**: Value iteration does one Bellman update per state per iteration. Policy iteration does full policy evaluation (many updates) then one policy improvement step. Policy iteration converges in fewer outer iterations but each iteration is more expensive. For small MDPs, policy iteration is usually faster. For large MDPs, value iteration is simpler.

## Beyond Dynamic Programming

DP requires knowing the transition model P(s'|s,a). When the model is unknown, you learn from experience:

- **Q-Learning**: learn Q(s,a) values from (s, a, r, s') tuples. Off-policy, model-free. Q(s,a) ← Q(s,a) + alpha * (r + gamma * max_a' Q(s', a') - Q(s,a)).
- **SARSA**: on-policy variant. Uses the action actually taken in the next state.
- **Deep Q-Networks (DQN)**: approximate Q(s,a) with a neural network. Handles continuous/high-dimensional state spaces. Add experience replay and target networks for stability.
- **Policy Gradient**: directly optimize the policy with gradient ascent on expected reward. REINFORCE, PPO, A2C.

These are beyond the scope of this chapter's objectives, but the MDP framework and dynamic programming are the foundation all of them build on.
