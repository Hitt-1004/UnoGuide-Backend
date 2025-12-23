const mongoose = require('mongoose')
const studentRecordSchema = new mongoose.Schema({
   schoolId:{
    type: mongoose.Types.ObjectId,
    ref: "School",
    required: true,
   },
   classId:{
    type: mongoose.Types.ObjectId,
    required: true,
   },


  //  studentRecords:[{
  //   type:Object,
  //   required: true,
  //  }],
  
   studentRecords:{
    type:Array,
    // default: [],
    required: true,
   },
  
  //  createdBy:{
  //    type:String,
  //    required: true,
  //  },

})

module.exports=mongoose.model('StudentRecord', studentRecordSchema);

