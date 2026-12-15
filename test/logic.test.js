"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { initialBG, bgSingleMoves, bgApply, getBestTurnMoves, checkXO } = require("../server");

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