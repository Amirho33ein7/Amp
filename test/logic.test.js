"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { initialBG, bgSingleMoves, bgApply, getBestTurnMoves, checkXO, QUESTIONS, startPenalty, setPenaltyRoles, publicRoom } = require("../server");

test("XO detects a horizontal win", () => {
  assert.deepEqual(checkXO(["X","X","X","","","","","",""]), [0,1,2]);
});

test("XO does not report a winner on an unfinished board", () => {
  assert.equal(checkXO(["X","O","X","O","X","","","",""]), null);
});

test("backgammon starts with fifteen checkers per side", () => {
  const state = initialBG();
  const white = state.board.reduce((sum,n) => sum + Math.max(0,n), 0);
  const black = state.board.reduce((sum,n) => sum + Math.max(0,-n), 0);
  assert.equal(white, 15);
  assert.equal(black, 15);
});

test("backgammon opening position produces legal moves for both sides", () => {
  const state = initialBG();
  state.dice = [1,2];
  assert.ok(getBestTurnMoves(state, 0).length > 0);
  assert.ok(getBestTurnMoves(state, 1).length > 0);
});

test("a blot is hit and moved to the bar", () => {
  const state = { board:Array(24).fill(0), bar:[0,0], off:[0,0] };
  state.board[5] = 1;
  state.board[4] = -1;
  const move = bgSingleMoves(state, 0, 1).find(m => m.from === 5 && m.to === 4);
  assert.ok(move);
  const next = bgApply(state, 0, move);
  assert.equal(next.board[4], 1);
  assert.equal(next.bar[1], 1);
});

test("a checker on the bar must enter before other checkers", () => {
  const state = { board:Array(24).fill(0), bar:[1,0], off:[0,0], dice:[1] };
  const moves = bgSingleMoves(state, 0, 1);
  assert.ok(moves.length > 0);
  assert.ok(moves.every(m => m.from === "bar"));
});

test("a checker can bear off when all own checkers are home", () => {
  const state = { board:Array(24).fill(0), bar:[0,0], off:[14,15] };
  state.board[5] = 1;
  const move = bgSingleMoves(state, 0, 6).find(m => m.from === 5 && m.to === "off");
  assert.ok(move);
});

test("quiz question bank has valid four-option answers", () => {
  assert.ok(QUESTIONS.length >= 20);
  for (const question of QUESTIONS) {
    assert.equal(question.options?.length || question.o?.length, 4);
    assert.ok(Number.isInteger(question.a));
    assert.ok(question.a >= 0 && question.a < 4);
  }
});

test("penalty roles switch after five shots", () => {
  const room = {
    players:new Map([["player-a",{id:"player-a"}],["player-b",{id:"player-b"}]]),
    gameState:null
  };
  startPenalty(room);
  assert.equal(room.gameState.keeperId, "player-a");
  assert.equal(room.gameState.shooterId, "player-b");
  room.gameState.shotIndex = 5;
  setPenaltyRoles(room);
  assert.equal(room.gameState.keeperId, "player-b");
  assert.equal(room.gameState.shooterId, "player-a");
});

test("penalty choices stay hidden until both players submit", () => {
  const room = {
    code:"123456", game:"penalty", hostId:"player-a", status:"playing", createdAt:1,
    players:new Map([
      ["player-a",{id:"player-a",name:"A",connected:true}],
      ["player-b",{id:"player-b",name:"B",connected:true}]
    ]),
    gameState:{
      phase:"choosing",shotIndex:0,suddenDeath:false,extraIndex:0,
      keeperId:"player-a",shooterId:"player-b",goals:{"player-a":0,"player-b":0},
      choices:{"player-a":2},history:[],reveal:null,winnerId:null
    }
  };
  const visible = publicRoom(room);
  assert.equal(visible.state.submitted, 1);
  assert.equal("choices" in visible.state, false);
  assert.equal(visible.state.reveal, null);
});
