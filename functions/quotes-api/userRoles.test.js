"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {catalystUserIsAdmin}=require("./userRoles");
test("recognizes authenticated Catalyst administrator role names",()=>{
 for(const name of ["Admin","Administrator"," Super  Admin ","App Administrator"])assert.equal(catalystUserIsAdmin({role_details:{role_name:name}}),true);
});
test("fails closed for absent roles, ordinary users and untrusted top-level flags",()=>{
 for(const user of [null,{}, {isAdmin:true}, {role:'Admin'}, {role_details:{role_name:'User'}}, {role_details:{role_name:'Admin Assistant'}}, {role_details:{role_name:5}}])assert.equal(catalystUserIsAdmin(user),false);
});
