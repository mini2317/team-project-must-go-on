// The live copy of one project in the Realtime Database: who may read it (members) and the slides.
// Slides are stored as JSON text because the Realtime Database drops empty arrays and turns arrays into objects.
export function liveMirror(database){
 return {async sync(id,project){
  const ref=database().ref(`live/${id}`);
  if(!project||project.deletedAt||!project.memberIds?.length)return ref.remove();
  await ref.update({members:Object.fromEntries(project.memberIds.map(uid=>[uid,true])),outline:project.outline?{revision:project.outline.revision||0,sections:JSON.stringify(project.outline.sections||[])}:null});
 }};
}
