import assert from "node:assert/strict";import test from "node:test";import {pineconeLabel} from "./pinecone-label.ts";
test("pinecone-label",()=>{assert.equal(pineconeLabel(0),"No pinecones");assert.equal(pineconeLabel(1),"1 pinecone");assert.equal(pineconeLabel(3.9),"3 pinecones");assert.equal(pineconeLabel(-1),"No pinecones")});
