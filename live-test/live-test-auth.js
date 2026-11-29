'use strict';
/* Live Test sign-in: who is this student?  ⚠ NOT SET UP YET — needs Simcha (see live-test/README.md).

   The test page never trusts a name a connection sends. A student's page asks for proof of who he is
   (student side), and the teacher's page checks that proof (teacher side) before taking any answer.

     LiveTestAuth.ready                         true when sign-in works on this site
     LiveTestAuth.student({room,peerId})        → {proof}      (student's page)
     LiveTestAuth.verify(proof,peerId,room)     → {studentId,studentName} or null   (teacher's page)

   Class Pointer already has this (join tickets from the classPointerShareAuth server function), but its tickets
   are only for a Class Pointer lesson the teacher registered, and registering one makes the whole class connect to
   it from every activity. So the Live Test needs either a small server action of its own or Simcha's OK to reuse
   the Class Pointer lesson. Until then this file refuses everyone, and the pages say so.
   The local preview replaces it with fictional students (never committed). */
(function(root){
  if(root.LiveTestAuth)return;   // a stand-in was put in first (local preview only)
  const why='Signing in to the Live Test is not set up on this site yet.';
  root.LiveTestAuth={
    ready:false,why,
    async student(){throw new Error(why)},
    async verify(){return null}
  };
})(typeof window!=='undefined'?window:globalThis);
