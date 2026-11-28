---
title: Parking Lot FC
summary: Street soccer after dark, played with cars on a parking-lot pitch. Pass one phone around, play the computer, or keep a game going with someone across town using nothing but a link — and when you're both on, you watch each other line up the shot.
status: active
tags: [Games]
order: 6.5
image: /images/projects/parking-lot-fc.jpg
imageAlt: "Parking Lot FC on three phones — the title screen with its four ways to play, an opponent's aim line drawn live, and a goal"
links:
  - label: Play it now
    href: /parking-lot-fc
---

**[Play Parking Lot FC →](/parking-lot-fc)**

It's soccer with cars. Three cars a side on a floodlit parking lot, one ball, two goals, first to three. You don't steer anything. You drag back from one of your cars like a slingshot, let go, and tap the screen once while it's rolling for a burst of nitro. The SUV hits like a truck; the wedge is light and fast. Own goals count, and every goal gets an instant replay.

I wanted a game my son and I could play from different places without either of us installing anything or making an account. The rule I set was simple: someone texts a link, the other person taps it, and it just plays.

![A replay of the last move, the menu that follows it, and a shot being watched live](/images/projects/parking-lot-fc-live.jpg)

## Four ways to play

**Play by text** is the one that came out of that rule. You take your shot, text the link, and your opponent opens it, watches a replay of what you did, and shoots back. You can keep several games going with different people at once. When you're both in the same game at the same moment it goes live: you see the other person's aim line as they pull back and change their mind, and their shot plays on your screen as they let go.

**Online rivalry** is one link for one matchup, kept forever. You each take a seat, play a move whenever you like, and the all-time score is kept for you.

**Couch** is one phone passed back and forth. **Vs CPU** is for practice. The computer simulates its options before every shot, so it finds bank shots.

## How the text-a-link part works

A texted game lives in the link, not on a server. The physics is deterministic — the same shot from the same board gives the same result on every phone — so a whole match fits in the link: the board, the score and the last shot, about 320 characters. When you open it, your phone replays their shot exactly, as video-style footage with the move labelled, then hands you the controls. (The server keeps a copy of the latest move so the other phone can notice it, but the link is the real thing.)

The live part sits on top of that. Each phone keeps a stream open to the site, and the server pushes aim, shots and finished moves through it as they happen. If a message gets lost, the saved move corrects the board, so the two phones can't drift apart. If the stream isn't available, the game quietly falls back to checking every few seconds.

## The rest of it

It's pixel art drawn in code, and every sound is synthesized — the crashes, the ball off a post, the engines, the crowd — so there are no image or audio files and nothing to download. It runs in the phone's browser, and you can add it to your home screen. A closed page can't buzz your pocket yet, so the text still does the nudging.

I built it in conversation with Claude, one feature at a time.

It isn't bug free. If something breaks, [tell me](/contact).
