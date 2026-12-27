---
title: Pixel Cloud Golf
summary: A golf hole that is a painting when you stand still and a cloud of dots when you move. Hit a shot and the picture breaks apart, carries you down the fairway, and turns back into a painting where the ball lands.
status: ongoing
tags: [Games, AI]
order: 6.7
image: /images/projects/pixel-cloud.jpg
imageAlt: "Pixel Cloud Golf: a golf ball sitting in the grass beside three small stones, with the hole out of focus behind it"
video: /pixel-cloud/pixel-cloud.mp4
links:
  - label: Try the demo
    href: /pixel-cloud
---

**[Try the demo →](/pixel-cloud)**

It runs in your browser with nothing to install. It loads about 20 MB, and it is happiest on a computer with a decent graphics card.

This is an experiment, not a finished game. I wanted to know whether a game could look like a photograph up close without building every blade of grass in 3D.

## How it works

- **Close up, it's a picture.** The ball sits in a sharp close-up of real-looking grass, with the hole blurred behind it the way a camera lens would do it.
- **Standing still, it's a painting.** Each spot you play from has its own detailed painting, made with an AI image model from a 3D sketch of the hole.
- **Moving, it's a cloud.** Every pixel in the painting knows how far away it is. When you hit, the painting becomes millions of dots at their true distances, and the camera flies through them.
- **Landing, it's a painting again.** The dots settle back into the next picture.

The trick is agreeing on the zones in advance: which part is a photo, which part is a painting and which part is dots, all sharing the same camera, sun and distances.

## What I learned

The dots are at their best as the magic *between* pictures. As a whole world they still look rougher than a good painting, especially the trees. My favourite part is the start: down in the grass behind the ball, then rising up to see the hole.

## Try this

Press **Hit a shot**, or **Build it from dots** to watch the hole put itself together. **Show the dots alone** takes the painting away so you can see what is underneath.
