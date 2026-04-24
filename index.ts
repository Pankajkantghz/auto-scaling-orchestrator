import express from "express";

import {
  AutoScalingClient,
  SetDesiredCapacityCommand,
  DescribeAutoScalingInstancesCommand,
  TerminateInstanceInAutoScalingGroupCommand
} from "@aws-sdk/client-auto-scaling";

import {
  EC2Client,
  DescribeInstancesCommand
} from "@aws-sdk/client-ec2";

const app = express();

const client = new AutoScalingClient({
  region: "ap-south-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY,
    secretAccessKey: process.env.AWS_ACCESS_SECRET,
  }
});

const ec2Client = new EC2Client({
  region: "ap-south-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY,
    secretAccessKey: process.env.AWS_ACCESS_SECRET,
  }
});

const ALL_MACHINES = [];

async function refreshInstances() {

  const command = new DescribeAutoScalingInstancesCommand();

  const data = await client.send(command);

  const ec2Command = new DescribeInstancesCommand({
    InstanceIds: data.AutoScalingInstances?.map(
      x => x.InstanceId
    )
  });

  const ec2Response = await ec2Client.send(ec2Command);

  // update machine list here
}

refreshInstances();

setInterval(() => {
  refreshInstances();
}, 10000);

app.get("/:projectId", async (req, res) => {

  const idleMachine = ALL_MACHINES.find(
    x => x.isUsed === false
  );

  if (!idleMachine) {

    res.status(404).send("No idle machine found");

    return;
  }

  idleMachine.isUsed = true;

  const command = new SetDesiredCapacityCommand({
    AutoScalingGroupName: "vscode-asg",

    DesiredCapacity:
      ALL_MACHINES.length +
      (
        5 -
        ALL_MACHINES.filter(
          x => x.isUsed === false
        ).length
      )
  });

  await client.send(command);

  res.send({
    ip: idleMachine.ip
  });
});

app.post("/destroy", async (req, res) => {

  const machineId = req.body.machineId;

  const command =
    new TerminateInstanceInAutoScalingGroupCommand({

      InstanceId: machineId,

      ShouldDecrementDesiredCapacity: true
    });

  await client.send(command);

  res.send({
    message: "Machine terminated"
  });
});

app.listen(9092, () => {
  console.log("Orchestrator running on port 9092");
});
